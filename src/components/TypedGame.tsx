import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Country } from '../data/flagsData'
import { describe } from '../lib/describe'
import { useGameClock } from '../hooks/useGameClock'
import { flash, preload, shake } from '../lib/feedback'
import { matchCountry } from '../lib/matching'
import { sample, shuffle } from '../lib/random'
import { formatTime, readBest, saveBest, timeBudgetMs, type BestResult, type TimeLevel } from '../lib/timing'
import { ClockStat } from './ClockStat'
import { FlagImage } from './FlagImage'
import { Button, ProgressBar, Stat } from './ui'

type Reveal = { kind: 'correct' | 'fuzzy' | 'skipped'; typed: string }

const REVEAL_MS: Record<Reveal['kind'], number> = { correct: 650, fuzzy: 1200, skipped: 1600 }

/**
 * Type-the-name round: the whole pool (Classic) or `count` random flags from it (Random).
 * With a time level the whole round gets a budget; when it runs out the rest counts as unanswered.
 * Remount it (change its key) to start a new round.
 */
export function TypedGame({
  pool,
  count,
  level,
  bestKey,
  onRestart,
}: {
  pool: Country[]
  count?: number
  level: TimeLevel
  bestKey: string
  onRestart: () => void
}) {
  const [queue] = useState(() => (count ? sample(pool, count) : shuffle(pool)))
  const [index, setIndex] = useState(0)
  const [score, setScore] = useState(0)
  const [missed, setMissed] = useState<Country[]>([])
  const [input, setInput] = useState('')
  const [reveal, setReveal] = useState<Reveal | null>(null)
  const [timeUp, setTimeUp] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const total = queue.length
  const finished = index >= total || timeUp
  const current = finished ? undefined : queue[index]
  const budget = timeBudgetMs(level, total)
  const { elapsed, remaining } = useGameClock({ running: !finished, budgetMs: budget, onTimeUp: () => setTimeUp(true) })

  useEffect(() => {
    preload(queue[index + 1]?.flagUrl)
    preload(queue[index + 2]?.flagUrl)
  }, [index, queue])

  useEffect(() => {
    if (!reveal) return
    const timer = setTimeout(() => {
      setReveal(null)
      setInput('')
      setIndex((i) => i + 1)
    }, REVEAL_MS[reveal.kind])
    return () => clearTimeout(timer)
  }, [reveal])

  useEffect(() => {
    if (!reveal) inputRef.current?.focus()
  }, [reveal, index])

  function accept(kind: 'correct' | 'fuzzy', typed: string) {
    setScore((s) => s + 1)
    setReveal({ kind, typed })
    flash(cardRef.current, 'green')
  }

  function handleChange(value: string) {
    setInput(value)
    if (!reveal && current && matchCountry(value, current) === 'exact') accept('correct', value)
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (reveal || !current || !input.trim()) return
    const result = matchCountry(input, current)
    if (result === 'none') {
      flash(cardRef.current, 'red')
      shake(cardRef.current)
      return
    }
    accept(result === 'exact' ? 'correct' : 'fuzzy', input)
  }

  function skip() {
    if (reveal || !current) return
    setMissed((m) => [...m, current])
    setReveal({ kind: 'skipped', typed: input })
    flash(cardRef.current, 'amber')
  }

  if (finished) {
    // A flag still on screen when the clock ran out counts as answered only if it was already accepted.
    const answered = index + (reveal ? 1 : 0)
    return (
      <TypedSummary
        score={score}
        total={total}
        missed={missed}
        unanswered={timeUp ? queue.slice(answered) : []}
        elapsed={Math.min(elapsed, budget ?? elapsed)}
        timeUp={timeUp}
        bestKey={bestKey}
        onRestart={onRestart}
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
        <Stat label="Score" value={`${score}/${total}`} tone="good" />
        <Stat label="Flag" value={`${Math.min(index + 1, total)}/${total}`} />
        <Stat label="Skipped" value={missed.length} tone={missed.length ? 'bad' : 'default'} />
        <ClockStat elapsed={elapsed} remaining={remaining} />
      </div>
      <ProgressBar value={index} max={total} />

      <div ref={cardRef} className={`mt-6 rounded-3xl p-6 ring-1 transition-colors duration-300 sm:p-10 ${revealTone}`}>
        <FlagImage key={current.id} src={current.flagUrl} eager className="mx-auto aspect-[3/2] w-full max-w-md" />

        <div className="mt-6 h-14 text-center" aria-live="polite">
          {reveal && (
            <div className="animate-pop">
              <div className={`text-2xl font-bold ${reveal.kind === 'skipped' ? 'text-amber-300' : 'text-emerald-300'}`}>
                {reveal.kind === 'skipped' ? '↷ ' : '✓ '}
                {current.name}
              </div>
              {subtitle && <div className="text-xs text-slate-400">{subtitle}</div>}
              {reveal.kind === 'fuzzy' && (
                <div className="text-xs text-slate-400">Accepted “{reveal.typed}” as a close match</div>
              )}
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-2 flex flex-col gap-3 sm:flex-row">
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => handleChange(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && skip()}
            disabled={!!reveal}
            placeholder="Type the name…"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            aria-label="Name"
            className="min-w-0 flex-1 rounded-xl bg-slate-950/80 px-4 py-3 text-lg text-white ring-1 ring-white/10 outline-none transition-shadow placeholder:text-slate-500 focus:ring-2 focus:ring-sky-400 disabled:opacity-60"
          />
          <div className="flex gap-2">
            <Button type="submit" variant="primary" disabled={!!reveal || !input.trim()} className="flex-1 sm:flex-none">
              Guess
            </Button>
            <Button type="button" onClick={skip} disabled={!!reveal} className="flex-1 sm:flex-none">
              Skip
            </Button>
          </div>
        </form>
        <p className="mt-3 text-center text-xs text-slate-500">
          Exact names are accepted as you type · <kbd className="font-mono">Enter</kbd> checks close spellings ·{' '}
          <kbd className="font-mono">Esc</kbd> skips
        </p>
      </div>
    </div>
  )
}

function TypedSummary({
  score,
  total,
  missed,
  unanswered,
  elapsed,
  timeUp,
  bestKey,
  onRestart,
}: {
  score: number
  total: number
  missed: Country[]
  unanswered: Country[]
  elapsed: number
  timeUp: boolean
  bestKey: string
  onRestart: () => void
}) {
  // Read the previous best and save the new one exactly once, when the summary mounts.
  const [{ previous, isNewBest }] = useState<{ previous: BestResult | null; isNewBest: boolean }>(() => {
    const previous = readBest(bestKey)
    return { previous, isNewBest: saveBest(bestKey, { score, total, timeMs: elapsed }) }
  })
  const pct = total ? Math.round((score / total) * 100) : 0
  const review = [...missed, ...unanswered]

  return (
    <div className="mx-auto max-w-3xl animate-pop text-center">
      <div className="rounded-3xl bg-slate-900/60 p-8 ring-1 ring-white/10">
        <div className="text-6xl">{timeUp ? '⏰' : pct === 100 ? '🏆' : pct >= 70 ? '🎉' : '🧭'}</div>
        {timeUp && <p className="mt-2 font-semibold text-rose-300">Time is up!</p>}
        <h2 className="mt-4 text-3xl font-bold text-white">
          {score}/{total}
        </h2>
        <p className="text-slate-400">
          {pct}% correct · {formatTime(elapsed)}
          {score > 0 && ` · ${(elapsed / 1000 / Math.max(1, score + missed.length)).toFixed(1)} s per flag`}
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
