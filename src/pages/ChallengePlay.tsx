import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { SettingsSummary } from '../components/GameSetup'
import { LeaderboardTable } from '../components/LeaderboardTable'
import { ShareLink } from '../components/ShareLink'
import { TypedGame } from '../components/TypedGame'
import { Button, PageHeader } from '../components/ui'
import { allFlags, flagsData } from '../data/flagsData'
import { challengeItems, challengeUrl, decodeChallenge, rememberChallenge } from '../lib/challenge'
import { useGameGuard } from '../lib/gameGuard'
import { bestPerPlayer, cleanPlayer, isShared, SCORE_SAVED_EVENT, topScores, type ScoreRow } from '../lib/leaderboard'
import { DoppelgangerGame } from './Doppelgangers'

// The globe (d3-geo + map data) loads only for map challenges.
const MapRound = lazy(() => import('./MapQuiz').then((m) => ({ default: m.MapRound })))

const POLL_MS = 15_000

export default function ChallengePlay() {
  const { code = '' } = useParams()
  const [params] = useSearchParams()
  const by = cleanPlayer(params.get('by') ?? '')
  const config = useMemo(() => decodeChallenge(code), [code])
  const [playing, setPlaying] = useState(false)
  const [round, setRound] = useState(0)
  const { active } = useGameGuard()

  useEffect(() => {
    if (config) rememberChallenge(code, by)
  }, [code, by, config])

  if (!config) {
    return (
      <div className="mx-auto max-w-xl animate-fade-in py-16 text-center">
        <div className="text-5xl">🧩</div>
        <h1 className="mt-4 text-2xl font-bold text-white">This challenge link does not work</h1>
        <p className="mt-2 text-slate-400">It may have been cut off when it was copied. Ask for the link again, or make a new challenge.</p>
        <Link to="/challenge" className="mt-6 inline-block">
          <Button variant="primary">⚔️ New challenge</Button>
        </Link>
      </div>
    )
  }

  const items = challengeItems(config)
  const board = `challenge:${code}`
  const boardLabel = `${by ? `${by}'s challenge` : 'Challenge'} · ${items.join(' · ')}`.slice(0, 200)
  const url = challengeUrl(code, by)
  const common = {
    bestKey: board,
    boardLabel,
    seed: config.seed,
    onRestart: () => setRound((r) => r + 1),
    onChangeSettings: () => setPlaying(false),
  }

  let game = null
  if (playing) {
    if (config.game === 'typed') {
      const pool = allFlags.filter((c) => config.kinds[c.kind])
      game = (
        <TypedGame key={round} {...common} pool={pool} universe={pool} count={Math.min(config.count, pool.length)} level={config.level} speedTyping={config.speedTyping} />
      )
    } else if (config.game === 'map') {
      game = (
        <Suspense fallback={<p className="py-20 text-center text-slate-400">Loading the globe…</p>}>
          <MapRound key={round} {...common} kinds={config.kinds} count={config.count} mode={config.mode} level={config.level} speedTyping={config.speedTyping} />
        </Suspense>
      )
    } else {
      const pool = flagsData.filter((c) => config.territories || !c.isTerritory)
      game = <DoppelgangerGame key={round} {...common} pool={pool} length={config.length} />
    }
  }

  return (
    <div className="animate-fade-in">
      <PageHeader
        title={by ? `⚔️ ${by} challenges you` : '⚔️ Challenge'}
        subtitle="Same round for everyone. Highest score wins, the first saved result counts."
      >
        {playing && <SettingsSummary items={items} onEnd={() => setPlaying(false)} />}
      </PageHeader>

      {playing ? (
        game
      ) : (
        <div className="mx-auto max-w-3xl animate-fade-in rounded-3xl bg-slate-900/60 p-6 ring-1 ring-white/10 sm:p-8">
          <div className="flex flex-wrap gap-1.5">
            {items.map((item) => (
              <span key={item} className="rounded-full bg-slate-950/60 px-2.5 py-1 text-xs text-slate-300 ring-1 ring-white/10">
                {item}
              </span>
            ))}
          </div>
          <ul className="mt-4 space-y-1 text-sm text-slate-400">
            <li>🎯 Everyone gets the same {config.game === 'doppelgangers' ? 'questions' : 'flags'} in the same order.</li>
            <li>🏆 Points count speed, streaks and hints, like in the normal games.</li>
            <li>☝️ Your first saved result goes on the board; replays are practice.</li>
          </ul>
          <Button variant="primary" className="mt-6 w-full px-8 text-base sm:w-auto" onClick={() => {
            setRound((r) => r + 1)
            setPlaying(true)
          }}>
            ▶ Play the challenge
          </Button>
          <div className="mt-6 border-t border-white/5 pt-5">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Invite more friends</div>
            <ShareLink url={url} text={`${by || 'I'} challenge${by ? 's' : ''} you to a flag quiz!`} />
          </div>
        </div>
      )}

      {!active && <Standings board={board} />}
    </div>
  )
}

/** The challenge's leaderboard; refreshes every 15 s and right after a score is saved. */
function Standings({ board }: { board: string }) {
  const [rows, setRows] = useState<ScoreRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = () =>
      topScores({ board }).then(
        (r) => {
          if (cancelled) return
          setRows(bestPerPlayer(r))
          setError(null)
        },
        (err: Error) => !cancelled && setError(err.message),
      )
    load()
    const timer = setInterval(load, POLL_MS)
    window.addEventListener(SCORE_SAVED_EVENT, load)
    return () => {
      cancelled = true
      clearInterval(timer)
      window.removeEventListener(SCORE_SAVED_EVENT, load)
    }
  }, [board])

  return (
    <section className="mx-auto mt-10 max-w-3xl">
      <h2 className="mb-3 flex items-center justify-between text-sm font-semibold uppercase tracking-wider text-slate-400">
        <span>🏆 Standings</span>
        {rows && <span className="text-xs font-normal normal-case tracking-normal text-slate-500">{rows.length} played</span>}
      </h2>
      {!isShared && (
        <p className="mb-3 text-xs text-amber-200/80">The shared leaderboard is not set up yet, so only results from this device show here.</p>
      )}
      {error ? (
        <p className="text-sm text-rose-300">{error}</p>
      ) : rows ? (
        <LeaderboardTable rows={rows} empty="Nobody has finished this challenge yet." />
      ) : (
        <p className="text-sm text-slate-500">
          <span className="animate-pulse">Loading…</span>
        </p>
      )}
    </section>
  )
}
