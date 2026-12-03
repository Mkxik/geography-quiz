import { useState } from 'react'
import { SCORE_LABEL, type Scoreboard } from '../lib/scoring'
import { formatTime, readBest, saveBest, type BestResult } from '../lib/timing'
import { SubmitScore } from './SubmitScore'

const fmt = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString()}`

/** Score tile with a floating "+120" / "−50" after every change. */
export function ScoreStat({ board }: { board: Scoreboard }) {
  return (
    <div className="relative rounded-xl bg-slate-900/70 px-3 py-2 ring-1 ring-white/5">
      <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
        Points{board.multiplier !== 1 && <span className="ml-1 text-amber-300">×{board.multiplier}</span>}
      </div>
      <div className={`text-lg font-bold tabular-nums ${board.total < 0 ? 'text-rose-400' : 'text-amber-300'}`}>
        {board.total.toLocaleString()}
      </div>
      {board.last && (
        <span
          key={board.last.id}
          className={`pointer-events-none absolute -top-3 right-1 animate-float-up rounded-md bg-slate-950/80 px-1 text-sm font-bold ${
            board.last.points >= 0 ? 'text-emerald-300' : 'text-rose-300'
          }`}
        >
          {fmt(board.last.points)}
        </span>
      )}
    </div>
  )
}

/**
 * End-of-round points: total, breakdown per kind and the personal best for this configuration.
 * Saves the personal best once, when it mounts, and offers to put the result on the leaderboard.
 */
export function ScoreSummary({
  board,
  bestKey,
  boardLabel,
  score,
  total,
  timeMs,
}: {
  board: Scoreboard
  /** Configuration key, shared by the personal best and the leaderboard board. */
  bestKey: string
  /** The configuration in words, shown on the leaderboard. */
  boardLabel: string
  score: number
  total: number
  timeMs: number
}) {
  const [{ previous, isNewBest }] = useState<{ previous: BestResult | null; isNewBest: boolean }>(() => {
    const previous = readBest(bestKey)
    return { previous, isNewBest: saveBest(bestKey, { points: board.total, score, total, timeMs }) }
  })

  return (
    <div className="mx-auto mt-5 max-w-sm text-left">
      <div className="text-center">
        <div className={`text-4xl font-extrabold tabular-nums ${board.total < 0 ? 'text-rose-400' : 'text-amber-300'}`}>
          {board.total.toLocaleString()} <span className="text-lg font-semibold text-slate-400">points</span>
        </div>
        {isNewBest ? (
          <p className="mt-2 inline-block rounded-full bg-emerald-500/15 px-3 py-1 text-sm font-semibold text-emerald-300 ring-1 ring-emerald-400/40">
            ★ New personal best
          </p>
        ) : (
          previous && (
            <p className="mt-2 text-sm text-slate-400">
              Best: {previous.points.toLocaleString()} points ({previous.score}/{previous.total} in{' '}
              {formatTime(previous.timeMs)})
            </p>
          )
        )}
      </div>
      {board.breakdown.length > 0 && (
        <dl className="mt-4 divide-y divide-white/5 rounded-xl bg-slate-950/40 px-4 py-1 text-sm ring-1 ring-white/5">
          {board.breakdown.map((e) => (
            <div key={e.kind} className="flex justify-between py-1.5">
              <dt className="text-slate-400">{SCORE_LABEL[e.kind]}</dt>
              <dd className={`font-semibold tabular-nums ${e.points < 0 ? 'text-rose-300' : 'text-emerald-300'}`}>
                {fmt(e.points)}
              </dd>
            </div>
          ))}
          {board.multiplier !== 1 && (
            <div className="py-1.5 text-xs text-slate-500">Earned points include the ×{board.multiplier} multiplier.</div>
          )}
        </dl>
      )}
      {total > 0 && (
        <SubmitScore board={bestKey} boardLabel={boardLabel} points={board.total} correct={score} total={total} timeMs={timeMs} />
      )}
    </div>
  )
}
