import { useEffect, useRef, useState } from 'react'
import type { Country } from '../data/flagsData'
import { useGameClock } from '../hooks/useGameClock'
import { useGameRunning } from '../lib/gameGuard'
import { describe } from '../lib/describe'
import { flash, preload, shake } from '../lib/feedback'
import { sample, seededRng, shuffle } from '../lib/random'
import { multiplierFor, POINTS, speedBonus, streakBonus, useScore } from '../lib/scoring'
import { formatTime, timeBudgetMs, type TimeLevel } from '../lib/timing'
import { ClockStat } from './ClockStat'
import { FlagImage } from './FlagImage'
import { NameAnswer, type NameResult } from './NameAnswer'
import { ScoreStat, ScoreSummary } from './Score'
import { Button, ProgressBar, Stat } from './ui'

type Reveal = { kind: NameResult | 'skipped'; typed: string; points: number }

const REVEAL_MS: Record<Reveal['kind'], number> = { exact: 700, speed: 600, fuzzy: 1200, skipped: 1600 }

/**
 * Type-the-name round: the whole pool (Classic) or `count` random flags from it (Random).
 * With a time level the whole round gets a budget; when it runs out the rest counts as unanswered.
 * Remount it (change its key) to start a new round.
 */
export function TypedGame({
  pool,
  universe,
  count,
  level,
  speedTyping,
  bestKey,
  boardLabel,
  seed,
  onRestart,
  onChangeSettings,
}: {
  pool: Country[]
  /** Every place an answer could be (for speed typing and the 4-choices hint). */
  universe: Country[]
  count?: number
  level: TimeLevel
  speedTyping: boolean
  bestKey: string
  boardLabel: string
  /** Same seed, same flags in the same order (challenges). */
  seed?: string
  onRestart: () => void
  onChangeSettings: () => void
}) {
  const [queue] = useState(() => {
    const rng = seed ? seededRng(seed) : Math.random
    return count ? sample(pool, count, rng) : shuffle(pool, rng)
  })
  const [index, setIndex] = useState(0)
  const [correct, setCorrect] = useState(0)
  const [streak, setStreak] = useState(0)
  const [missed, setMissed] = useState<Country[]>([])
  const [reveal, setReveal] = useState<Reveal | null>(null)
  const [timeUp, setTimeUp] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)
  const score = useScore(multiplierFor(level, speedTyping))
  const addScore = score.add

  const total = queue.length
  const finished = index >= total || timeUp
  const current = finished ? undefined : queue[index]
  const budget = timeBudgetMs(level, total)
  const { elapsed, remaining } = useGameClock({ running: !finished, budgetMs: budget, onTimeUp: () => setTimeUp(true) })
  useGameRunning(!finished)

  // When the current flag appeared, on the round clock.
  const shownAt = useRef(0)
  const clock = useRef({ elapsed, remaining })
  useEffect(() => {
    clock.current = { elapsed, remaining }
  })
  useEffect(() => {
    shownAt.current = clock.current.elapsed
  }, [index])

  useEffect(() => {
    preload(queue[index + 1]?.flagUrl)
    preload(queue[index + 2]?.flagUrl)
  }, [index, queue])

  useEffect(() => {
    if (!reveal) return
    const timer = setTimeout(() => {
      setReveal(null)
      if (index + 1 >= total && clock.current.remaining != null) {
        addScore('timeBonus', Math.floor(clock.current.remaining / 1000) * POINTS.timeBonusPerSecond)
      }
      setIndex((i) => i + 1)
    }, REVEAL_MS[reveal.kind])
    return () => clearTimeout(timer)
  }, [reveal, index, total, addScore])

  function handleCorrect(kind: NameResult, typed: string) {
    if (reveal) return
    const ms = clock.current.elapsed - shownAt.current
    const newStreak = streak + 1
    let points = score.add('name', POINTS.name)
    points += score.add('speed', speedBonus(ms, POINTS.nameSpeed))
    points += score.add('streak', streakBonus(newStreak))
    if (kind === 'fuzzy') points += score.add('typo', POINTS.typo)
    setStreak(newStreak)
    setCorrect((c) => c + 1)
    setReveal({ kind, typed, points })
    flash(cardRef.current, 'green')
  }

  function handleWrong() {
    score.add('wrong', POINTS.wrongName)
    flash(cardRef.current, 'red')
    shake(cardRef.current)
  }

  function skip() {
    if (reveal || !current) return
    setStreak(0)
    setMissed((m) => [...m, current])
    setReveal({ kind: 'skipped', typed: '', points: 0 })
    flash(cardRef.current, 'amber')
  }

  if (finished) {
    // A flag still on screen when the clock ran out counts as answered only if it was already accepted.
    const answered = index + (reveal ? 1 : 0)
    return (
      <TypedSummary
        score={score}
        correct={correct}
        total={total}
        missed={missed}
        unanswered={timeUp ? queue.slice(answered) : []}
        elapsed={Math.min(elapsed, budget ?? elapsed)}
        timeUp={timeUp}
        bestKey={bestKey}
        boardLabel={boardLabel}
        onRestart={onRestart}
        onChangeSettings={onChangeSettings}
      />
    )
  }
  if (!current) return null

  const revealTone =
    reveal?.kind === 'skipped'
      ? 'ring-amber-400/70 bg-amber-500/5'
      : reveal
        ? 'ring-emerald-400/70 bg-emerald-500/5'
        : 'ring-white/10 bg-slate-900/60'
  const subtitle = describe(current)

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <ScoreStat board={score} />
        <Stat label="Flag" value={`${Math.min(index + 1, total)}/${total}`} />
        <Stat label="Streak" value={`🔥 ${streak}`} />
        <ClockStat elapsed={elapsed} remaining={remaining} />
      </div>
      <ProgressBar value={index} max={total} />

      <div ref={cardRef} className={`mt-6 rounded-3xl p-6 ring-1 transition-colors duration-300 sm:p-10 ${revealTone}`}>
        <FlagImage key={current.id} src={current.flagUrl} eager className="mx-auto aspect-[3/2] w-full max-w-md" />

        <div className="mt-6 h-16 text-center" aria-live="polite">
          {reveal && (
            <div className="animate-pop">
              <div className={`text-2xl font-bold ${reveal.kind === 'skipped' ? 'text-amber-300' : 'text-emerald-300'}`}>
                {reveal.kind === 'skipped' ? '↷ ' : '✓ '}
                {current.name}
                {reveal.points !== 0 && <span className="ml-2 text-base text-amber-300">+{reveal.points}</span>}
              </div>
              {subtitle && <div className="text-xs text-slate-400">{subtitle}</div>}
              {reveal.kind === 'fuzzy' && (
                <div className="text-xs text-slate-400">Accepted “{reveal.typed}” as a close match (typo −15)</div>
              )}
            </div>
          )}
        </div>

        <NameAnswer
          key={`answer-${current.id}`}
          target={current}
          universe={universe}
          speedTyping={speedTyping}
          disabled={!!reveal}
          onCorrect={handleCorrect}
          onWrong={handleWrong}
          onGiveUp={skip}
          onHint={(cost) => score.add('hint', cost)}
        />
      </div>
    </div>
  )
}

function TypedSummary({
  score,
  correct,
  total,
  missed,
  unanswered,
  elapsed,
  timeUp,
  bestKey,
  boardLabel,
  onRestart,
  onChangeSettings,
}: {
  score: ReturnType<typeof useScore>
  correct: number
  total: number
  missed: Country[]
  unanswered: Country[]
  elapsed: number
  timeUp: boolean
  bestKey: string
  boardLabel: string
  onRestart: () => void
  onChangeSettings: () => void
}) {
  const pct = total ? Math.round((correct / total) * 100) : 0
  const review = [...missed, ...unanswered]

  return (
    <div className="mx-auto max-w-3xl animate-pop text-center">
      <div className="rounded-3xl bg-slate-900/60 p-8 ring-1 ring-white/10">
        <div className="text-6xl">{timeUp ? '⏰' : pct === 100 ? '🏆' : pct >= 70 ? '🎉' : '🧭'}</div>
        {timeUp && <p className="mt-2 font-semibold text-rose-300">Time is up!</p>}
        <h2 className="mt-4 text-2xl font-bold text-white">
          {correct}/{total} correct
        </h2>
        <p className="text-slate-400">
          {pct}% · {formatTime(elapsed)}
          {correct > 0 && ` · ${(elapsed / 1000 / Math.max(1, correct + missed.length)).toFixed(1)} s per flag`}
        </p>
        <ScoreSummary board={score} bestKey={bestKey} boardLabel={boardLabel} score={correct} total={total} timeMs={elapsed} />
        <div className="mt-6 flex justify-center gap-2">
          <Button onClick={onChangeSettings}>⚙ Change settings</Button>
          <Button variant="primary" onClick={onRestart}>
            Play again
          </Button>
        </div>
      </div>
      {review.length > 0 && (
        <div className="mt-8 text-left">
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-400">
            Flags to review {unanswered.length > 0 && `(${unanswered.length} not reached)`}
          </h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {review.slice(0, 60).map((c) => (
              <div key={c.id} className="rounded-xl bg-slate-900/60 p-3 ring-1 ring-white/5">
                <FlagImage src={c.flagUrl} alt={`Flag of ${c.name}`} className="aspect-[3/2] w-full" />
                <div className="mt-2 text-center text-sm font-medium text-slate-200">{c.name}</div>
                {describe(c) && <div className="text-center text-[11px] text-slate-500">{describe(c)}</div>}
              </div>
            ))}
          </div>
          {review.length > 60 && <p className="mt-3 text-center text-xs text-slate-500">…and {review.length - 60} more</p>}
        </div>
      )}
    </div>
  )
}
