import { readPlayer, type ScoreRow } from '../lib/leaderboard'
import { formatTime } from '../lib/timing'

const MEDAL = ['🥇', '🥈', '🥉']

/** Ranked scores, one row per player; the name saved in this browser is highlighted. */
export function LeaderboardTable({ rows, empty = 'No scores yet. Be the first!' }: { rows: ScoreRow[]; empty?: string }) {
  const me = readPlayer().toLocaleLowerCase()
  if (!rows.length) {
    return <p className="rounded-2xl bg-slate-900/60 px-4 py-10 text-center text-sm text-slate-400 ring-1 ring-white/5">{empty}</p>
  }
  return (
    <div className="overflow-hidden rounded-2xl bg-slate-900/60 ring-1 ring-white/10">
      <table className="w-full text-sm">
        <thead className="bg-slate-950/40 text-[11px] uppercase tracking-wider text-slate-500">
          <tr>
            <th className="px-3 py-2 text-left font-semibold">#</th>
            <th className="px-3 py-2 text-left font-semibold">Player</th>
            <th className="px-3 py-2 text-right font-semibold">Points</th>
            <th className="hidden px-3 py-2 text-right font-semibold sm:table-cell">Correct</th>
            <th className="hidden px-3 py-2 text-right font-semibold sm:table-cell">Time</th>
            <th className="hidden px-3 py-2 text-right font-semibold md:table-cell">When</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5">
          {rows.map((r, i) => {
            const mine = me && r.player.toLocaleLowerCase() === me
            return (
              <tr key={r.id ?? i} className={mine ? 'bg-sky-500/10' : ''}>
                <td className="px-3 py-2 font-semibold tabular-nums text-slate-400">{MEDAL[i] ?? i + 1}</td>
                <td className={`max-w-48 truncate px-3 py-2 font-medium ${mine ? 'text-sky-200' : 'text-white'}`}>
                  {r.player}
                  {mine && <span className="ml-1.5 text-xs text-sky-400">(you)</span>}
                </td>
                <td className={`px-3 py-2 text-right font-bold tabular-nums ${r.points < 0 ? 'text-rose-300' : 'text-amber-300'}`}>
                  {r.points.toLocaleString()}
                </td>
                <td className="hidden px-3 py-2 text-right tabular-nums text-slate-300 sm:table-cell">
                  {r.correct}/{r.total}
                </td>
                <td className="hidden px-3 py-2 text-right tabular-nums text-slate-400 sm:table-cell">{formatTime(r.time_ms)}</td>
                <td className="hidden px-3 py-2 text-right text-xs text-slate-500 md:table-cell">
                  {r.created_at ? new Date(r.created_at).toLocaleDateString() : ''}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
