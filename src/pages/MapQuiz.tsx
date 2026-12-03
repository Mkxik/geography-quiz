import { geoContains } from 'd3-geo'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ClockStat } from '../components/ClockStat'
import { FlagImage } from '../components/FlagImage'
import { Globe, type GlobeHandle, type GlobePick, type GlobePin } from '../components/Globe'
import { SettingsSummary, SetupField, SetupPanel } from '../components/GameSetup'
import { HintBar, type Hint } from '../components/HintBar'
import { KindToggles } from '../components/KindToggles'
import { NameAnswer, type NameResult } from '../components/NameAnswer'
import { ScoreStat, ScoreSummary } from '../components/Score'
import { TimeLevelSelect } from '../components/TimeLevelSelect'
import { Button, PageHeader, ProgressBar, Select, Stat, Toggle } from '../components/ui'
import { allFlags, type Country } from '../data/flagsData'
import { kindKey, kindsLabel, type KindSet } from '../lib/kinds'
import { MAP_MODES, type MapMode } from '../lib/mapModes'
import { useGameClock } from '../hooks/useGameClock'
import { useGameRunning } from '../lib/gameGuard'
import { describe } from '../lib/describe'
import { capitalOf, formatPopulation, populationOf, regionOf } from '../lib/facts'
import { flash, preload, shake } from '../lib/feedback'
import { sample, seededRng } from '../lib/random'
import { multiplierFor, POINTS, proximityPoints, speedBonus, streakBonus, useScore } from '../lib/scoring'
import { formatTime, timeBudgetMs, timeLevelLabel, type TimeLevel } from '../lib/timing'
import { distanceKm, framing, hasLocation, loadWorld, nearestIds, toleranceKm, type World } from '../lib/world'

type Mode = MapMode
const MODES = MAP_MODES

/** Clicking on a globe is slower than typing, so the time levels get stretched per mode. */
const TIME_FACTOR: Record<Mode, number> = { flag: 1.5, 'flag-name': 2.5, name: 1.2 }
const COUNT_OPTIONS = [10, 20, 30, 50].map((n) => ({ value: String(n), label: `${n} places` }))
const MAP_HINT_COST = { region: 30, nearby: 50, facts: 20, flag: 30 } as const

const GREEN = '#22c55e'
const RED = '#ef4444'
const AMBER = '#f59e0b'
const HINT_REGION = 'rgba(139, 92, 246, 0.45)'
const HINT_NEARBY = 'rgba(167, 139, 250, 0.9)'

export default function MapQuiz() {
  const [world, setWorld] = useState<World | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>('flag')
  const [count, setCount] = useState('10')
  const [kinds, setKinds] = useState<KindSet>({ country: true, territory: false, 'us-state': false })
  const [speedTyping, setSpeedTyping] = useState(false)
  const [level, setLevel] = useState<TimeLevel>('relaxed')
  const [playing, setPlaying] = useState(false)
  const [round, setRound] = useState(0)

  useEffect(() => {
    loadWorld().then(setWorld, (err: Error) => setError(err.message))
  }, [])

  const pool = useMemo(
    () => (world ? allFlags.filter((c) => kinds[c.kind] && hasLocation(world, c.id)) : []),
    [world, kinds],
  )
  const n = Math.min(Number(count), pool.length)
  const poolKey = kindKey(kinds)
  const typing = mode === 'flag-name' && speedTyping
  const modeInfo = MODES.find((m) => m.value === mode)!

  const summary = [modeInfo.label, `${n} places`, kindsLabel(kinds), ...(typing ? ['⚡ Speed typing'] : []), timeLevelLabel(level)]

  return (
    <div className="animate-fade-in">
      <PageHeader title="Map Quiz" subtitle={modeInfo.hint}>
        {playing && <SettingsSummary items={summary} onEnd={() => setPlaying(false)} />}
      </PageHeader>
      {error ? (
        <p className="text-center text-rose-300">Could not load the map: {error}</p>
      ) : playing && world ? (
        <MapGame
          key={round}
          world={world}
          pool={pool}
          count={n}
          mode={mode}
          level={level}
          speedTyping={typing}
          showStates={kinds['us-state']}
          bestKey={`map:${mode}:${poolKey}:${n}:${typing ? 'speed' : 'type'}:${level}`}
          boardLabel={summary.join(' · ')}
          onRestart={() => setRound((r) => r + 1)}
          onChangeSettings={() => setPlaying(false)}
        />
      ) : (
        <SetupPanel
          onStart={() => {
            setRound((r) => r + 1)
            setPlaying(true)
          }}
          disabled={!world || n === 0}
          note={
            !world ? (
              <span className="animate-pulse">Loading the globe…</span>
            ) : n === 0 ? (
              'Pick countries, territories, US states or any mix.'
            ) : (
              `${n} places out of ${pool.length}`
            )
          }
        >
          <SetupField label="Mode">
            <Select value={mode} onChange={setMode} options={MODES} label="Mode" />
          </SetupField>
          <SetupField label="Places">
            <Select value={count} onChange={setCount} options={COUNT_OPTIONS} label="Number of places" />
            <KindToggles value={kinds} onChange={setKinds} />
          </SetupField>
          {mode === 'flag-name' && (
            <SetupField label="Typing">
              <Toggle checked={speedTyping} onChange={setSpeedTyping}>
                ⚡ Speed typing (3 letters are enough, fewer points)
              </Toggle>
            </SetupField>
          )}
          <SetupField label="Time limit">
            <TimeLevelSelect value={level} onChange={setLevel} />
          </SetupField>
        </SetupPanel>
      )}
    </div>
  )
}

interface Answer {
  country: Country
  mapCorrect: boolean
  /** null when the player gave up without clicking. */
  distance: number | null
  nameCorrect: boolean | null
  points: number
}

type Phase = 'name' | 'map' | 'result'

interface MapGameProps {
  world: World
  pool: Country[]
  count: number
  mode: Mode
  level: TimeLevel
  speedTyping: boolean
  showStates: boolean
  bestKey: string
  boardLabel: string
  /** Same seed, same places in the same order (challenges). */
  seed?: string
  onRestart: () => void
  onChangeSettings: () => void
}

/**
 * A Map Quiz round that loads the globe itself, for challenges. `kinds` picks the places the
 * same way the Map Quiz page does, so a seed gives everyone the same round.
 */
export function MapRound({ kinds, ...props }: Omit<MapGameProps, 'world' | 'pool' | 'showStates'> & { kinds: KindSet }) {
  const [world, setWorld] = useState<World | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    loadWorld().then(setWorld, (err: Error) => setError(err.message))
  }, [])
  const pool = useMemo(
    () => (world ? allFlags.filter((c) => kinds[c.kind] && hasLocation(world, c.id)) : []),
    [world, kinds],
  )
  if (error) return <p className="text-center text-rose-300">Could not load the map: {error}</p>
  if (!world) {
    return (
      <div className="flex h-96 items-center justify-center text-slate-400">
        <span className="animate-pulse">Loading the globe…</span>
      </div>
    )
  }
  return <MapGame {...props} world={world} pool={pool} count={Math.min(props.count, pool.length)} showStates={kinds['us-state']} />
}

function MapGame({
  world,
  pool,
  count,
  mode,
  level,
  speedTyping,
  showStates,
  bestKey,
  boardLabel,
  seed,
  onRestart,
  onChangeSettings,
}: MapGameProps) {
  const [queue] = useState(() => sample(pool, count, seed ? seededRng(seed) : Math.random))
  const [index, setIndex] = useState(0)
  const [phase, setPhase] = useState<Phase>(mode === 'flag-name' ? 'name' : 'map')
  const [answers, setAnswers] = useState<Answer[]>([])
  const [nameResult, setNameResult] = useState<boolean | null>(null)
  const [pick, setPick] = useState<GlobePick | null>(null)
  const [streak, setStreak] = useState(0)
  const [timeUp, setTimeUp] = useState(false)
  // Map hints used for the current place.
  const [regionHint, setRegionHint] = useState(false)
  const [nearbyHint, setNearbyHint] = useState<string[] | null>(null)
  const [factsHint, setFactsHint] = useState(false)
  const [flagHint, setFlagHint] = useState(false)
  const questionPoints = useRef(0)
  const globe = useRef<GlobeHandle>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const score = useScore(multiplierFor(level, speedTyping))
  const add = (kind: Parameters<typeof score.add>[0], base: number) => {
    const p = score.add(kind, base)
    questionPoints.current += p
    return p
  }

  const total = queue.length
  const finished = index >= total || timeUp
  const target = queue[Math.min(index, total - 1)]
  const budget = timeBudgetMs(level, total, TIME_FACTOR[mode])
  const { elapsed, remaining } = useGameClock({
    running: !finished && phase !== 'result',
    budgetMs: budget,
    onTimeUp: () => setTimeUp(true),
  })
  useGameRunning(!finished)
  const last = phase === 'result' ? answers[answers.length - 1] : null

  // Start of the current phase on the round clock, for the speed bonuses.
  const phaseStart = useRef(0)
  const clock = useRef({ elapsed, remaining })
  useEffect(() => {
    clock.current = { elapsed, remaining }
  })
  useEffect(() => {
    phaseStart.current = clock.current.elapsed
  }, [index, phase])
  const sinceStart = () => clock.current.elapsed - phaseStart.current

  useEffect(() => {
    preload(queue[index + 1]?.flagUrl)
  }, [index, queue])

  function goNext() {
    if (index + 1 >= total && clock.current.remaining != null) {
      score.add('timeBonus', Math.floor(clock.current.remaining / 1000) * POINTS.timeBonusPerSecond)
    }
    setIndex((i) => i + 1)
    setPhase(mode === 'flag-name' ? 'name' : 'map')
    setNameResult(null)
    setPick(null)
    setRegionHint(false)
    setNearbyHint(null)
    setFactsHint(false)
    setFlagHint(false)
    questionPoints.current = 0
  }

  // Correct answers move on by themselves; misses wait so the player can look at the right place.
  useEffect(() => {
    if (phase !== 'result' || !last?.mapCorrect) return
    const timer = setTimeout(goNext, 1400)
    return () => clearTimeout(timer)
  })

  useEffect(() => {
    if (phase !== 'result') return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        goNext()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function nameCorrect(kind: NameResult) {
    add('name', POINTS.name)
    add('speed', speedBonus(sinceStart(), POINTS.nameSpeed))
    if (kind === 'fuzzy') add('typo', POINTS.typo)
    setNameResult(true)
    setPhase('map')
    flash(cardRef.current, 'green')
  }

  function nameWrong() {
    add('wrong', POINTS.wrongName)
    flash(cardRef.current, 'red')
    shake(cardRef.current)
  }

  function nameGiveUp() {
    setNameResult(false)
    setPhase('map')
    flash(cardRef.current, 'amber')
  }

  function reveal(mapCorrect: boolean, distance: number | null) {
    if (mapCorrect) {
      const newStreak = streak + 1
      add('location', POINTS.location)
      add('speed', speedBonus(sinceStart(), POINTS.locationSpeed))
      add('streak', streakBonus(newStreak))
      setStreak(newStreak)
      flash(cardRef.current, 'green')
    } else {
      if (distance != null) add('proximity', proximityPoints(distance))
      setStreak(0)
      flash(cardRef.current, 'red')
      const view = framing(world, [target.id])
      if (view) globe.current?.flyTo(view.center, view.zoom)
    }
    setAnswers((a) => [
      ...a,
      {
        country: target,
        mapCorrect,
        distance,
        nameCorrect: mode === 'flag-name' ? nameResult : null,
        points: questionPoints.current,
      },
    ])
    setPhase('result')
  }

  function handlePick(p: GlobePick) {
    if (phase !== 'map') return
    const shape = world.shapeById.get(target.id)
    const point = world.points[target.id]
    const distance = point ? distanceKm(p.lngLat, point) : Infinity
    const correct =
      p.id === target.id ||
      (shape != null && geoContains(shape.feature, p.lngLat)) ||
      distance <= toleranceKm(world, target.id)
    setPick(p)
    reveal(correct, correct ? 0 : Math.round(distance))
  }

  // Ids a hint may point at: places of the selected kinds, not only those in this round.
  const candidateIds = useMemo(() => pool.map((c) => c.id), [pool])
  const regionIds = useMemo(
    () => (regionHint ? pool.filter((c) => regionOf(c) === regionOf(target)).map((c) => c.id) : []),
    [regionHint, pool, target],
  )

  function buyHint(kind: keyof typeof MAP_HINT_COST, apply: () => void) {
    add('hint', MAP_HINT_COST[kind])
    apply()
  }

  const mapHints: Hint[] =
    phase === 'map'
      ? [
          {
            id: 'region',
            icon: '🗺',
            label: 'Show region',
            cost: MAP_HINT_COST.region,
            disabled: regionHint,
            onUse: () =>
              buyHint('region', () => {
                setRegionHint(true)
                const ids = pool.filter((c) => regionOf(c) === regionOf(target)).map((c) => c.id)
                const view = framing(world, ids)
                if (view) globe.current?.flyTo(view.center, view.zoom)
              }),
          },
          {
            id: 'nearby',
            icon: '🎯',
            label: '3 places',
            cost: MAP_HINT_COST.nearby,
            disabled: !!nearbyHint,
            onUse: () =>
              buyHint('nearby', () => {
                const ids = [target.id, ...nearestIds(world, target.id, candidateIds, 2)]
                setNearbyHint(ids)
                const view = framing(world, ids)
                if (view) globe.current?.flyTo(view.center, Math.min(view.zoom, 25))
              }),
          },
          {
            id: 'facts',
            icon: '💡',
            label: 'Facts',
            cost: MAP_HINT_COST.facts,
            disabled: factsHint,
            onUse: () => buyHint('facts', () => setFactsHint(true)),
          },
          ...(mode === 'name'
            ? [
                {
                  id: 'flag',
                  icon: '🏳️',
                  label: 'Show flag',
                  cost: MAP_HINT_COST.flag,
                  disabled: flagHint,
                  onUse: () => buyHint('flag', () => setFlagHint(true)),
                },
              ]
            : []),
        ]
      : []

  const fills = useMemo(() => {
    const map = new Map<string, string>()
    if (phase === 'map') {
      for (const id of regionIds) map.set(id, HINT_REGION)
      for (const id of nearbyHint ?? []) map.set(id, HINT_NEARBY)
    }
    if (phase === 'result' && last) {
      if (!last.mapCorrect && pick?.id && pick.id !== target.id) map.set(pick.id, RED)
      map.set(target.id, last.mapCorrect ? GREEN : AMBER)
    }
    return map
  }, [phase, last, pick, target, regionIds, nearbyHint])

  const pins = useMemo<GlobePin[]>(
    () => (phase === 'result' && pick && !last?.mapCorrect ? [{ lngLat: pick.lngLat, color: RED }] : []),
    [phase, pick, last],
  )

  if (finished) {
    return (
      <MapSummary
        answers={answers}
        total={total}
        mode={mode}
        score={score}
        elapsed={Math.min(elapsed, budget ?? elapsed)}
        timeUp={timeUp}
        bestKey={bestKey}
        boardLabel={boardLabel}
        onRestart={onRestart}
        onChangeSettings={onChangeSettings}
      />
    )
  }

  const mapScore = answers.filter((a) => a.mapCorrect).length
  const showName = mode === 'name' || phase === 'result' || nameResult != null
  const showFlag = mode !== 'name' || flagHint || phase === 'result'

  return (
    <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2">
          <ScoreStat board={score} />
          <Stat label="Place" value={`${index + 1}/${total}`} />
          <ClockStat elapsed={elapsed} remaining={remaining} />
          <Stat label="Found" value={`${mapScore} · 🔥${streak}`} tone="good" />
        </div>
        <ProgressBar value={index} max={total} />

        <div ref={cardRef} className="rounded-2xl bg-slate-900/60 p-5 ring-1 ring-white/10">
          {showFlag && (
            <FlagImage key={target.id} src={target.flagUrl} eager className="mx-auto aspect-[3/2] w-full max-w-64" />
          )}
          <div className="mt-3 min-h-14 text-center" aria-live="polite">
            {showName ? (
              <div className="animate-pop">
                <div
                  className={`font-bold ${mode === 'name' ? 'text-2xl' : 'text-xl'} ${
                    nameResult === false ? 'text-amber-300' : nameResult ? 'text-emerald-300' : 'text-white'
                  }`}
                >
                  {nameResult === false && '↷ '}
                  {nameResult && '✓ '}
                  {target.name}
                </div>
                {describe(target) && <div className="text-xs text-slate-400">{describe(target)}</div>}
              </div>
            ) : (
              <span className="text-sm text-slate-400">Which place is this?</span>
            )}
          </div>

          {phase === 'name' && (
            <NameAnswer
              key={`answer-${target.id}`}
              target={target}
              universe={pool}
              speedTyping={speedTyping}
              giveUpLabel="Don’t know"
              onCorrect={nameCorrect}
              onWrong={nameWrong}
              onGiveUp={nameGiveUp}
              onHint={(cost) => add('hint', cost)}
            />
          )}

          {phase === 'map' && (
            <div className="mt-2 text-center">
              {factsHint && <Facts world={world} country={target} />}
              <p className="text-sm text-sky-300">👆 Click it on the globe</p>
              <HintBar hints={mapHints} className="mt-3" />
              <Button variant="ghost" className="mt-2 text-xs" onClick={() => reveal(false, null)}>
                Show me (0 points)
              </Button>
            </div>
          )}

          {phase === 'result' && last && (
            <div className="mt-2 animate-pop text-center">
              {last.mapCorrect ? (
                <p className="font-semibold text-emerald-300">
                  ✓ Found it <span className="text-amber-300">{fmtPoints(last.points)}</span>
                </p>
              ) : (
                <>
                  <p className="font-semibold text-rose-300">
                    ✗{' '}
                    {last.distance == null
                      ? 'Here it is'
                      : `${last.distance.toLocaleString()} km off${pick?.id ? ` (that was ${nameOf(pick.id)})` : ''}`}
                  </p>
                  <p className="text-sm text-amber-300">{fmtPoints(last.points)} points for this one</p>
                  <Button variant="primary" className="mt-3 w-full" onClick={goNext}>
                    Next <kbd className="font-mono text-xs text-slate-700">Enter</kbd>
                  </Button>
                </>
              )}
            </div>
          )}
        </div>
        <p className="text-xs text-slate-500">
          Drag to rotate · scroll or pinch to zoom · small places are dots. Lost? ⟲ resets the view.
        </p>
      </div>

      <Globe
        ref={globe}
        world={world}
        fills={fills}
        pins={pins}
        showStates={showStates}
        pickable={phase === 'map'}
        onPick={handlePick}
        className="aspect-square w-full max-h-[78vh] rounded-3xl bg-slate-950/40 ring-1 ring-white/5"
      />
    </div>
  )
}

const fmtPoints = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`)

function Facts({ world, country }: { world: World; country: Country }) {
  const capital = capitalOf(country)
  const pop = populationOf(country)
  const area = world.shapeById.get(country.id)?.areaKm2
  const point = world.points[country.id]
  const facts = [
    capital && `🏛 Capital: ${capital}`,
    pop && `👥 Population: ~${formatPopulation(pop)}`,
    area && `📐 Area: ~${Math.round(area).toLocaleString()} km²`,
    point && `🧭 ${point[1] >= 0 ? 'Northern' : 'Southern'} and ${point[0] >= 0 ? 'Eastern' : 'Western'} hemisphere`,
    country.kind === 'territory' && country.sovereign && `🏳️ Belongs to: ${country.sovereign}`,
  ].filter(Boolean)
  return (
    <ul className="mb-3 animate-fade-in space-y-0.5 rounded-xl bg-violet-500/10 px-3 py-2 text-left text-sm text-violet-100 ring-1 ring-violet-400/30">
      {facts.map((f) => (
        <li key={String(f)}>{f}</li>
      ))}
    </ul>
  )
}

const NAME_BY_ID = new Map(allFlags.map((c) => [c.id, c.name]))
function nameOf(id: string): string {
  return NAME_BY_ID.get(id) ?? 'somewhere else'
}

function MapSummary({
  answers,
  total,
  mode,
  score,
  elapsed,
  timeUp,
  bestKey,
  boardLabel,
  onRestart,
  onChangeSettings,
}: {
  answers: Answer[]
  total: number
  mode: Mode
  score: ReturnType<typeof useScore>
  elapsed: number
  timeUp: boolean
  bestKey: string
  boardLabel: string
  onRestart: () => void
  onChangeSettings: () => void
}) {
  const mapScore = answers.filter((a) => a.mapCorrect).length
  const nameScore = answers.filter((a) => a.nameCorrect).length
  const correct = mode === 'flag-name' ? mapScore + nameScore : mapScore
  const max = mode === 'flag-name' ? total * 2 : total
  const misses = answers.filter((a) => !a.mapCorrect || a.nameCorrect === false)
  const distances = answers.filter((a) => !a.mapCorrect && a.distance != null).map((a) => a.distance!)
  const avgMiss = distances.length ? Math.round(distances.reduce((s, d) => s + d, 0) / distances.length) : null
  const pct = max ? Math.round((correct / max) * 100) : 0

  return (
    <div className="mx-auto max-w-3xl animate-pop text-center">
      <div className="rounded-3xl bg-slate-900/60 p-8 ring-1 ring-white/10">
        <div className="text-6xl">{timeUp ? '⏰' : pct === 100 ? '🏆' : pct >= 70 ? '🎉' : '🧭'}</div>
        {timeUp && <p className="mt-2 font-semibold text-rose-300">Time is up!</p>}
        <h2 className="mt-4 text-2xl font-bold text-white">
          {mapScore}/{total} found{mode === 'flag-name' && ` · ${nameScore}/${total} named`}
        </h2>
        <p className="text-slate-400">
          {pct}% · {formatTime(elapsed)}
          {avgMiss != null && ` · misses were ${avgMiss.toLocaleString()} km off on average`}
        </p>
        <ScoreSummary board={score} bestKey={bestKey} boardLabel={boardLabel} score={correct} total={max} timeMs={elapsed} />
        <div className="mt-6 flex justify-center gap-2">
          <Button onClick={onChangeSettings}>⚙ Change settings</Button>
          <Button variant="primary" onClick={onRestart}>
            Play again
          </Button>
        </div>
      </div>
      {answers.length > 0 && (
        <div className="mt-8 text-left">
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-400">
            Round details {misses.length > 0 && `· ${misses.length} to review`}
          </h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {answers.map(({ country, mapCorrect, nameCorrect, distance, points }) => (
              <div
                key={country.id}
                className={`rounded-xl bg-slate-900/60 p-3 ring-1 ${mapCorrect && nameCorrect !== false ? 'ring-emerald-400/20' : 'ring-rose-400/30'}`}
              >
                <FlagImage src={country.flagUrl} alt={`Flag of ${country.name}`} className="aspect-[3/2] w-full" />
                <div className="mt-2 text-center text-sm font-medium text-slate-200">{country.name}</div>
                <div className="text-center text-[11px] text-slate-500">
                  {[
                    mapCorrect ? 'found' : distance == null ? 'not placed' : `${distance.toLocaleString()} km off`,
                    nameCorrect === false && 'name missed',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
                <div className={`text-center text-xs font-semibold ${points < 0 ? 'text-rose-300' : 'text-amber-300'}`}>
                  {fmtPoints(points)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
