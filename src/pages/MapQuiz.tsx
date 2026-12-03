import { geoContains } from 'd3-geo'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ClockStat } from '../components/ClockStat'
import { FlagImage } from '../components/FlagImage'
import { Globe, type GlobeHandle, type GlobePick, type GlobePin } from '../components/Globe'
import { TimeLevelSelect } from '../components/TimeLevelSelect'
import { Button, PageHeader, ProgressBar, Select, Stat, Toggle } from '../components/ui'
import { flagsData, type Country } from '../data/flagsData'
import { useGameClock } from '../hooks/useGameClock'
import { describe } from '../lib/describe'
import { flash, preload, shake } from '../lib/feedback'
import { matchCountry } from '../lib/matching'
import { sample } from '../lib/random'
import { formatTime, readBest, saveBest, timeBudgetMs, type BestResult, type TimeLevel } from '../lib/timing'
import { distanceKm, extentDeg, hasLocation, loadWorld, toleranceKm, type World } from '../lib/world'

type Mode = 'flag' | 'flag-name' | 'name'

const MODES: { value: Mode; label: string; hint: string }[] = [
  { value: 'flag', label: '🏳️ Flag → map', hint: 'See a flag, find the place on the globe.' },
  { value: 'flag-name', label: '🏳️ Flag → name + map', hint: 'Name the flag first, then find it on the globe.' },
  { value: 'name', label: '🔤 Name → map', hint: 'See a name, find the place on the globe.' },
]

/** Clicking on a globe is slower than typing, so the time levels get stretched per mode. */
const TIME_FACTOR: Record<Mode, number> = { flag: 1.5, 'flag-name': 2.5, name: 1.2 }
const COUNT_OPTIONS = [10, 20, 30, 50].map((n) => ({ value: String(n), label: `${n} places` }))

const GREEN = '#22c55e'
const RED = '#ef4444'
const AMBER = '#f59e0b'

export default function MapQuiz() {
  const [world, setWorld] = useState<World | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>('flag')
  const [count, setCount] = useState('10')
  const [countries, setCountries] = useState(true)
  const [territories, setTerritories] = useState(false)
  const [level, setLevel] = useState<TimeLevel>('relaxed')
  const [round, setRound] = useState(0)

  useEffect(() => {
    loadWorld().then(setWorld, (err: Error) => setError(err.message))
  }, [])

  const pool = useMemo(
    () =>
      world
        ? flagsData.filter((c) => (c.kind === 'country' ? countries : territories) && hasLocation(world, c.id))
        : [],
    [world, countries, territories],
  )
  const n = Math.min(Number(count), pool.length)
  const poolKey = `${countries ? 'c' : ''}${territories ? 't' : ''}`

  return (
    <div className="animate-fade-in">
      <PageHeader title="Map Quiz" subtitle={MODES.find((m) => m.value === mode)!.hint}>
        <Select value={mode} onChange={setMode} options={MODES} label="Mode" />
        <Select value={count} onChange={setCount} options={COUNT_OPTIONS} label="Number of places" />
        <Toggle checked={countries} onChange={setCountries}>
          Countries
        </Toggle>
        <Toggle checked={territories} onChange={setTerritories}>
          Territories
        </Toggle>
        <TimeLevelSelect value={level} onChange={setLevel} />
      </PageHeader>
      {error ? (
        <p className="text-center text-rose-300">Could not load the map: {error}</p>
      ) : !world ? (
        <div className="flex h-96 items-center justify-center text-slate-400">
          <span className="animate-pulse">Loading the globe…</span>
        </div>
      ) : n === 0 ? (
        <p className="text-center text-slate-400">Pick countries, territories or both.</p>
      ) : (
        <MapGame
          key={`${mode}-${poolKey}-${n}-${level}-${round}`}
          world={world}
          pool={pool}
          count={n}
          mode={mode}
          level={level}
          bestKey={`map:${mode}:${poolKey}:${n}:${level}`}
          onRestart={() => setRound((r) => r + 1)}
        />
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
}

type Phase = 'name' | 'map' | 'result'

function MapGame({
  world,
  pool,
  count,
  mode,
  level,
  bestKey,
  onRestart,
}: {
  world: World
  pool: Country[]
  count: number
  mode: Mode
  level: TimeLevel
  bestKey: string
  onRestart: () => void
}) {
  const [queue] = useState(() => sample(pool, count))
  const [index, setIndex] = useState(0)
  const [phase, setPhase] = useState<Phase>(mode === 'flag-name' ? 'name' : 'map')
  const [answers, setAnswers] = useState<Answer[]>([])
  const [nameResult, setNameResult] = useState<boolean | null>(null)
  const [input, setInput] = useState('')
  const [pick, setPick] = useState<GlobePick | null>(null)
  const [timeUp, setTimeUp] = useState(false)
  const globe = useRef<GlobeHandle>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const total = queue.length
  const finished = index >= total || timeUp
  const target = queue[Math.min(index, total - 1)]
  const budget = timeBudgetMs(level, total, TIME_FACTOR[mode])
  const { elapsed, remaining } = useGameClock({
    running: !finished && phase !== 'result',
    budgetMs: budget,
    onTimeUp: () => setTimeUp(true),
  })
  const last = phase === 'result' ? answers[answers.length - 1] : null

  useEffect(() => {
    preload(queue[index + 1]?.flagUrl)
  }, [index, queue])

  useEffect(() => {
    if (phase === 'name') inputRef.current?.focus()
  }, [phase, index])

  function goNext() {
    setIndex((i) => i + 1)
    setPhase(mode === 'flag-name' ? 'name' : 'map')
    setNameResult(null)
    setInput('')
    setPick(null)
  }

  // Correct answers move on by themselves; misses wait so the player can look at the right place.
  useEffect(() => {
    if (phase !== 'result' || !last?.mapCorrect) return
    const timer = setTimeout(goNext, 1300)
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

  function acceptName(correct: boolean) {
    setNameResult(correct)
    setPhase('map')
    flash(cardRef.current, correct ? 'green' : 'amber')
  }

  function handleNameChange(value: string) {
    setInput(value)
    if (phase === 'name' && matchCountry(value, target) === 'exact') acceptName(true)
  }

  function handleNameSubmit(e: FormEvent) {
    e.preventDefault()
    if (phase !== 'name' || !input.trim()) return
    if (matchCountry(input, target) === 'none') {
      flash(cardRef.current, 'red')
      shake(cardRef.current)
      return
    }
    acceptName(true)
  }

  function reveal(mapCorrect: boolean, distance: number | null) {
    setAnswers((a) => [...a, { country: target, mapCorrect, distance, nameCorrect: mode === 'flag-name' ? nameResult : null }])
    setPhase('result')
    const point = world.points[target.id]
    if (mapCorrect) flash(cardRef.current, 'green')
    else {
      flash(cardRef.current, 'red')
      if (point) globe.current?.flyTo(point, Math.min(40, Math.max(1.2, 45 / extentDeg(world, target.id))))
    }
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

  const fills = useMemo(() => {
    const map = new Map<string, string>()
    if (phase !== 'result' || !last) return map
    if (!last.mapCorrect && pick?.id && pick.id !== target.id) map.set(pick.id, RED)
    map.set(target.id, last.mapCorrect ? GREEN : AMBER)
    return map
  }, [phase, last, pick, target])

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
        elapsed={Math.min(elapsed, budget ?? elapsed)}
        timeUp={timeUp}
        bestKey={bestKey}
        onRestart={onRestart}
      />
    )
  }

  const mapScore = answers.filter((a) => a.mapCorrect).length
  const nameScore = answers.filter((a) => a.nameCorrect).length
  const showName = mode === 'name' || phase === 'result' || nameResult != null

  return (
    <div className="grid gap-4 lg:grid-cols-[20rem_1fr]">
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2">
          <Stat label={mode === 'flag-name' ? 'Map' : 'Score'} value={`${mapScore}/${total}`} tone="good" />
          {mode === 'flag-name' ? (
            <Stat label="Names" value={`${nameScore}/${total}`} tone="good" />
          ) : (
            <Stat label="Place" value={`${index + 1}/${total}`} />
          )}
          <ClockStat elapsed={elapsed} remaining={remaining} />
          <Stat label="Misses" value={answers.length - mapScore} tone={answers.length - mapScore ? 'bad' : 'default'} />
        </div>
        <ProgressBar value={index} max={total} />

        <div ref={cardRef} className="rounded-2xl bg-slate-900/60 p-5 ring-1 ring-white/10">
          {mode !== 'name' && (
            <FlagImage key={target.id} src={target.flagUrl} eager className="mx-auto aspect-[3/2] w-full max-w-64" />
          )}
          <div className="mt-3 min-h-14 text-center" aria-live="polite">
            {showName ? (
              <div className={mode === 'name' && phase !== 'result' ? 'text-2xl font-bold text-white' : 'animate-pop'}>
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
            <form onSubmit={handleNameSubmit} className="mt-2 flex flex-col gap-2">
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => handleNameChange(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && acceptName(false)}
                placeholder="Type the name…"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                aria-label="Name"
                className="rounded-xl bg-slate-950/80 px-3 py-2.5 text-white ring-1 ring-white/10 outline-none placeholder:text-slate-500 focus:ring-2 focus:ring-sky-400"
              />
              <div className="grid grid-cols-2 gap-2">
                <Button type="submit" variant="primary" disabled={!input.trim()}>
                  Guess
                </Button>
                <Button type="button" onClick={() => acceptName(false)}>
                  Don’t know
                </Button>
              </div>
            </form>
          )}

          {phase === 'map' && (
            <div className="mt-2 text-center">
              <p className="text-sm text-sky-300">👆 Click it on the globe</p>
              <Button variant="ghost" className="mt-2 text-xs" onClick={() => reveal(false, null)}>
                Show me
              </Button>
            </div>
          )}

          {phase === 'result' && last && (
            <div className="mt-2 animate-pop text-center">
              {last.mapCorrect ? (
                <p className="font-semibold text-emerald-300">✓ Found it</p>
              ) : (
                <>
                  <p className="font-semibold text-rose-300">
                    ✗{' '}
                    {last.distance == null
                      ? 'Here it is'
                      : `${last.distance.toLocaleString()} km off${pick?.id ? ` (that was ${nameOf(pick.id)})` : ''}`}
                  </p>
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
        pickable={phase === 'map'}
        onPick={handlePick}
        className="aspect-square w-full max-h-[78vh] rounded-3xl bg-slate-950/40 ring-1 ring-white/5"
      />
    </div>
  )
}

const NAME_BY_ID = new Map(flagsData.map((c) => [c.id, c.name]))
function nameOf(id: string): string {
  return NAME_BY_ID.get(id) ?? 'somewhere else'
}

function MapSummary({
  answers,
  total,
  mode,
  elapsed,
  timeUp,
  bestKey,
  onRestart,
}: {
  answers: Answer[]
  total: number
  mode: Mode
  elapsed: number
  timeUp: boolean
  bestKey: string
  onRestart: () => void
}) {
  const mapScore = answers.filter((a) => a.mapCorrect).length
  const nameScore = answers.filter((a) => a.nameCorrect).length
  const score = mode === 'flag-name' ? mapScore + nameScore : mapScore
  const max = mode === 'flag-name' ? total * 2 : total
  const [{ previous, isNewBest }] = useState<{ previous: BestResult | null; isNewBest: boolean }>(() => {
    const previous = readBest(bestKey)
    return { previous, isNewBest: saveBest(bestKey, { score, total: max, timeMs: elapsed }) }
  })
  const misses = answers.filter((a) => !a.mapCorrect || a.nameCorrect === false)
  const distances = answers.filter((a) => !a.mapCorrect && a.distance != null).map((a) => a.distance!)
  const avgMiss = distances.length ? Math.round(distances.reduce((s, d) => s + d, 0) / distances.length) : null
  const pct = max ? Math.round((score / max) * 100) : 0

  return (
    <div className="mx-auto max-w-3xl animate-pop text-center">
      <div className="rounded-3xl bg-slate-900/60 p-8 ring-1 ring-white/10">
        <div className="text-6xl">{timeUp ? '⏰' : pct === 100 ? '🏆' : pct >= 70 ? '🎉' : '🧭'}</div>
        {timeUp && <p className="mt-2 font-semibold text-rose-300">Time is up!</p>}
        <h2 className="mt-4 text-3xl font-bold text-white">
          {score}/{max}
        </h2>
        <p className="text-slate-400">
          {mode === 'flag-name' && `${mapScore} on the map + ${nameScore} names · `}
          {pct}% · {formatTime(elapsed)}
          {avgMiss != null && ` · misses were ${avgMiss.toLocaleString()} km off on average`}
        </p>
        {isNewBest ? (
          <p className="mt-3 inline-block rounded-full bg-emerald-500/15 px-3 py-1 text-sm font-semibold text-emerald-300 ring-1 ring-emerald-400/40">
            ★ New personal best
          </p>
        ) : (
          previous && (
            <p className="mt-3 text-sm text-slate-400">
              Best: {previous.score}/{previous.total} in {formatTime(previous.timeMs)}
            </p>
          )
        )}
        <div>
          <Button variant="primary" className="mt-6" onClick={onRestart}>
            Play again
          </Button>
        </div>
      </div>
      {misses.length > 0 && (
        <div className="mt-8 text-left">
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-400">To review</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {misses.map(({ country, mapCorrect, nameCorrect, distance }) => (
              <div key={country.id} className="rounded-xl bg-slate-900/60 p-3 ring-1 ring-white/5">
                <FlagImage src={country.flagUrl} alt={`Flag of ${country.name}`} className="aspect-[3/2] w-full" />
                <div className="mt-2 text-center text-sm font-medium text-slate-200">{country.name}</div>
                <div className="text-center text-[11px] text-slate-500">
                  {[
                    !mapCorrect && (distance == null ? 'not placed' : `${distance.toLocaleString()} km off`),
                    nameCorrect === false && 'name missed',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
