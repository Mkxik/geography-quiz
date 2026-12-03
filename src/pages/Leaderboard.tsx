import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { LeaderboardTable } from '../components/LeaderboardTable'
import { Button, Chip, PageHeader, Select } from '../components/ui'
import { bestPerPlayer, GAME_LABEL, isShared, SCORE_SAVED_EVENT, topScores, type LeaderboardGame, type ScoreRow } from '../lib/leaderboard'

const GAMES: LeaderboardGame[] = ['map', 'random', 'classic', 'continents', 'doppelgangers']

type Load = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; rows: ScoreRow[] }

export default function Leaderboard() {
  const [params, setParams] = useSearchParams()
  const game = (GAMES.find((g) => g === params.get('game')) ?? 'map') as LeaderboardGame
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let cancelled = false
    topScores({ game }).then(
      (rows) => !cancelled && setLoad({ status: 'ready', rows }),
      (err: Error) => !cancelled && setLoad({ status: 'error', message: err.message }),
    )
    return () => {
      cancelled = true
    }
  }, [game, reload])

  useEffect(() => {
    const refresh = () => setReload((r) => r + 1)
    window.addEventListener(SCORE_SAVED_EVENT, refresh)
    return () => window.removeEventListener(SCORE_SAVED_EVENT, refresh)
  }, [])

  // Boards (configurations) of this game, the busiest first.
  const boards = useMemo(() => {
    if (load.status !== 'ready') return []
    const byBoard = new Map<string, { label: string; rows: ScoreRow[] }>()
    for (const r of load.rows) {
      const entry = byBoard.get(r.board) ?? { label: r.board_label, rows: [] }
      entry.rows.push(r)
      byBoard.set(r.board, entry)
    }
    return [...byBoard.entries()]
      .map(([board, { label, rows }]) => ({ board, label, rows: bestPerPlayer(rows) }))
      .sort((a, b) => b.rows.length - a.rows.length || a.label.localeCompare(b.label))
  }, [load])

  const selected = boards.find((b) => b.board === params.get('board')) ?? boards[0]

  function choose(next: { game?: LeaderboardGame; board?: string }) {
    const p = new URLSearchParams()
    p.set('game', next.game ?? game)
    if (next.board) p.set('board', next.board)
    setParams(p, { replace: true })
  }

  return (
    <div className="animate-fade-in">
      <PageHeader title="🏆 Leaderboard" subtitle="Best score per player, for every game and setting.">
        <Button variant="ghost" onClick={() => setReload((r) => r + 1)}>
          ↻ Refresh
        </Button>
      </PageHeader>

      {!isShared && (
        <p className="mb-4 rounded-xl bg-amber-500/10 px-4 py-3 text-sm text-amber-200 ring-1 ring-amber-400/30">
          The shared leaderboard is not set up yet, so this shows only scores saved on this device.
        </p>
      )}

      <div className="mb-4 flex flex-wrap gap-2">
        {GAMES.map((g) => (
          <Chip key={g} active={g === game} onClick={() => choose({ game: g })}>
            {GAME_LABEL[g]}
          </Chip>
        ))}
      </div>

      {load.status === 'loading' ? (
        <p className="py-10 text-center text-slate-400">
          <span className="animate-pulse">Loading scores…</span>
        </p>
      ) : load.status === 'error' ? (
        <p className="py-10 text-center text-rose-300">{load.message}</p>
      ) : !selected ? (
        <LeaderboardTable rows={[]} empty="No scores for this game yet. Play a round and save your score!" />
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Select
              value={selected.board}
              onChange={(board) => choose({ board })}
              options={boards.map((b) => ({ value: b.board, label: `${b.label} (${b.rows.length})` }))}
              label="Settings"
            />
            <span className="text-xs text-slate-500">
              {boards.length} {boards.length === 1 ? 'setting' : 'settings'} played
            </span>
          </div>
          <LeaderboardTable rows={selected.rows.slice(0, 50)} />
        </>
      )}
    </div>
  )
}
