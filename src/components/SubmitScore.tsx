import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  bestPerPlayer,
  cleanPlayer,
  gameOf,
  isShared,
  MAX_PLAYER_LENGTH,
  readPlayer,
  submitScore,
  topScores,
} from '../lib/leaderboard'
import { Button } from './ui'

const POSTED_KEY = 'gq:challenges-posted:v1'

function postedChallenges(): string[] {
  try {
    return JSON.parse(localStorage.getItem(POSTED_KEY) ?? '[]') as string[]
  } catch {
    return []
  }
}

type State =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'saved'; rank: number; players: number }
  | { status: 'error'; message: string }

/**
 * "Save your score" after a round: a name and one click puts the result on the shared leaderboard.
 * A challenge takes only the first result from this browser, so replays cannot farm it.
 */
export function SubmitScore({
  board,
  boardLabel,
  points,
  correct,
  total,
  timeMs,
}: {
  board: string
  boardLabel: string
  points: number
  correct: number
  total: number
  timeMs: number
}) {
  const game = gameOf(board)
  const isChallenge = game === 'challenge'
  const [player, setPlayer] = useState(readPlayer)
  const [state, setState] = useState<State>({ status: 'idle' })
  const [alreadyPosted] = useState(() => isChallenge && postedChallenges().includes(board))

  async function save(e: FormEvent) {
    e.preventDefault()
    const name = cleanPlayer(player)
    if (!name || state.status === 'saving') return
    setState({ status: 'saving' })
    try {
      await submitScore({ game, board, board_label: boardLabel, player: name, points, correct, total, time_ms: timeMs })
      if (isChallenge) localStorage.setItem(POSTED_KEY, JSON.stringify([...postedChallenges(), board].slice(-200)))
      const ranked = bestPerPlayer(await topScores({ board }))
      const rank = ranked.findIndex((r) => r.player.toLocaleLowerCase() === name.toLocaleLowerCase()) + 1
      setState({ status: 'saved', rank, players: ranked.length })
    } catch (err) {
      setState({ status: 'error', message: (err as Error).message })
    }
  }

  const boardLink = isChallenge ? null : `/leaderboard?game=${game}&board=${encodeURIComponent(board)}`

  if (alreadyPosted) {
    return (
      <p className="mx-auto mt-5 max-w-sm rounded-xl bg-slate-950/40 px-4 py-3 text-sm text-slate-400 ring-1 ring-white/5">
        Your first result for this challenge is already on the board. Replays are for practice.
      </p>
    )
  }

  if (state.status === 'saved') {
    return (
      <div className="mx-auto mt-5 max-w-sm animate-pop rounded-xl bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200 ring-1 ring-emerald-400/30">
        <div className="font-semibold">
          ✓ Saved{state.rank > 0 && ` · #${state.rank} of ${state.players} ${state.players === 1 ? 'player' : 'players'}`}
        </div>
        {!isShared && <div className="mt-1 text-xs text-emerald-200/70">Kept on this device only: the shared leaderboard is not set up.</div>}
        {boardLink && (
          <Link to={boardLink} className="mt-1 inline-block text-xs font-semibold text-emerald-300 underline hover:text-white">
            See the leaderboard →
          </Link>
        )}
      </div>
    )
  }

  return (
    <form onSubmit={save} className="mx-auto mt-5 max-w-sm rounded-xl bg-slate-950/40 p-4 text-left ring-1 ring-white/5">
      <label htmlFor="player-name" className="text-sm font-semibold text-white">
        🏆 Put your score on the leaderboard
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id="player-name"
          value={player}
          onChange={(e) => setPlayer(e.target.value)}
          maxLength={MAX_PLAYER_LENGTH}
          placeholder="Your name or nickname"
          autoComplete="nickname"
          className="min-w-0 flex-1 rounded-xl bg-slate-900 px-3 py-2 text-sm text-white ring-1 ring-white/10 outline-none placeholder:text-slate-500 focus:ring-2 focus:ring-sky-400"
        />
        <Button type="submit" variant="primary" disabled={!cleanPlayer(player) || state.status === 'saving'}>
          {state.status === 'saving' ? 'Saving…' : 'Save'}
        </Button>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        {state.status === 'error' ? (
          <span className="text-rose-300">{state.message}. Try again.</span>
        ) : isShared ? (
          'Everyone with the link sees the name and the score.'
        ) : (
          'The shared leaderboard is not set up, so this stays on this device.'
        )}
      </p>
    </form>
  )
}
