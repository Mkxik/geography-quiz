import { useState } from 'react'
import { Link } from 'react-router-dom'
import { SetupField, SetupPanel } from '../components/GameSetup'
import { KindToggles } from '../components/KindToggles'
import { ShareLink } from '../components/ShareLink'
import { TimeLevelSelect } from '../components/TimeLevelSelect'
import { Button, PageHeader, Select, Toggle } from '../components/ui'
import {
  CHALLENGE_GAMES,
  challengeItems,
  challengeUrl,
  encodeChallenge,
  newSeed,
  recentChallenges,
  rememberChallenge,
  decodeChallenge,
  type ChallengeConfig,
  type ChallengeGame,
} from '../lib/challenge'
import type { KindSet } from '../lib/kinds'
import { cleanPlayer, MAX_PLAYER_LENGTH, readPlayer, rememberPlayer } from '../lib/leaderboard'
import { MAP_MODES, type MapMode } from '../lib/mapModes'
import type { TimeLevel } from '../lib/timing'

const TYPED_COUNTS = [10, 20, 30, 50].map((n) => ({ value: String(n), label: `${n} flags` }))
const MAP_COUNTS = [10, 15, 20, 30].map((n) => ({ value: String(n), label: `${n} places` }))
const DOPPEL_LENGTHS = [10, 25, 50].map((n) => ({ value: String(n), label: `${n} questions` }))

export default function Challenge() {
  const [game, setGame] = useState<ChallengeGame>('map')
  const [count, setCount] = useState('10')
  const [mode, setMode] = useState<MapMode>('flag')
  const [kinds, setKinds] = useState<KindSet>({ country: true, territory: false, 'us-state': false })
  const [speedTyping, setSpeedTyping] = useState(false)
  const [level, setLevel] = useState<TimeLevel>('medium')
  const [length, setLength] = useState('10')
  const [territories, setTerritories] = useState(true)
  const [by, setBy] = useState(readPlayer)
  const [created, setCreated] = useState<{ code: string; by: string } | null>(null)
  const [recent] = useState(recentChallenges)

  const noKinds = game !== 'doppelgangers' && !Object.values(kinds).some(Boolean)

  function create() {
    const seed = newSeed()
    const config: ChallengeConfig =
      game === 'typed'
        ? { game, count: +count, kinds, speedTyping, level, seed }
        : game === 'map'
          ? { game, mode, count: +count, kinds, speedTyping: mode === 'flag-name' && speedTyping, level, seed }
          : { game, length: +length, territories, seed }
    const code = encodeChallenge(config)
    const name = cleanPlayer(by)
    rememberPlayer(name)
    rememberChallenge(code, name)
    setCreated({ code, by: name })
  }

  return (
    <div className="animate-fade-in">
      <PageHeader title="⚔️ Challenge friends" subtitle="Make a link, send it around, see who scores the most on the same round." />

      {created ? (
        <div className="mx-auto max-w-3xl animate-pop rounded-3xl bg-slate-900/60 p-6 ring-1 ring-white/10 sm:p-8">
          <div className="text-4xl">🔗</div>
          <h2 className="mt-3 text-xl font-bold text-white">Your challenge is ready</h2>
          <p className="mt-1 text-sm text-slate-400">
            Everyone who opens the link gets the same {game === 'doppelgangers' ? 'questions' : 'flags'} in the same order. The first
            saved result of each player counts, and the standings are on the challenge page.
          </p>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {challengeItems(decodeChallenge(created.code)!).map((item) => (
              <span key={item} className="rounded-full bg-slate-950/60 px-2.5 py-1 text-xs text-slate-300 ring-1 ring-white/10">
                {item}
              </span>
            ))}
          </div>
          <div className="mt-5">
            <ShareLink url={challengeUrl(created.code, created.by)} text={`${created.by || 'I'} challenge${created.by ? 's' : ''} you to a flag quiz!`} />
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link to={`/c/${created.code}${created.by ? `?by=${encodeURIComponent(created.by)}` : ''}`}>
              <Button variant="primary">▶ Play it yourself</Button>
            </Link>
            <Button variant="ghost" onClick={() => setCreated(null)}>
              New challenge
            </Button>
          </div>
        </div>
      ) : (
        <SetupPanel
          title="New challenge"
          description="Pick the game and the settings. Your friends play exactly the same round."
          startLabel="🔗 Create challenge link"
          onStart={create}
          disabled={noKinds}
          note={noKinds ? 'Pick countries, territories, US states or any mix.' : 'The link holds everything, no sign-up needed.'}
        >
          <SetupField label="Game">
            <Select value={game} onChange={setGame} options={CHALLENGE_GAMES} label="Game" />
            <span className="text-sm text-slate-400">{CHALLENGE_GAMES.find((g) => g.value === game)!.hint}</span>
          </SetupField>

          {game === 'map' && (
            <SetupField label="Mode">
              <Select value={mode} onChange={setMode} options={MAP_MODES} label="Mode" />
            </SetupField>
          )}

          {game === 'doppelgangers' ? (
            <SetupField label="Questions">
              <Select value={length} onChange={setLength} options={DOPPEL_LENGTHS} label="Questions" />
              <Toggle checked={territories} onChange={setTerritories}>
                Territories
              </Toggle>
            </SetupField>
          ) : (
            <SetupField label={game === 'map' ? 'Places' : 'Flags'}>
              <Select value={count} onChange={setCount} options={game === 'map' ? MAP_COUNTS : TYPED_COUNTS} label="How many" />
              <KindToggles value={kinds} onChange={setKinds} />
            </SetupField>
          )}

          {(game === 'typed' || (game === 'map' && mode === 'flag-name')) && (
            <SetupField label="Typing">
              <Toggle checked={speedTyping} onChange={setSpeedTyping}>
                ⚡ Speed typing (3 letters are enough, fewer points)
              </Toggle>
            </SetupField>
          )}

          {game !== 'doppelgangers' && (
            <SetupField label="Time limit">
              <TimeLevelSelect value={level} onChange={setLevel} />
            </SetupField>
          )}

          <SetupField label="Your name (shown to your friends)">
            <input
              value={by}
              onChange={(e) => setBy(e.target.value)}
              maxLength={MAX_PLAYER_LENGTH}
              placeholder="Optional"
              autoComplete="nickname"
              className="rounded-xl bg-slate-900 px-3 py-2.5 text-sm text-white ring-1 ring-white/10 outline-none placeholder:text-slate-500 focus:ring-2 focus:ring-sky-400"
            />
          </SetupField>
        </SetupPanel>
      )}

      {recent.length > 0 && !created && (
        <div className="mx-auto mt-8 max-w-3xl">
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-400">Your recent challenges</h3>
          <div className="flex flex-col gap-2">
            {recent.map((r) => {
              const config = decodeChallenge(r.code)
              if (!config) return null
              return (
                <Link
                  key={r.code}
                  to={`/c/${r.code}${r.by ? `?by=${encodeURIComponent(r.by)}` : ''}`}
                  className="flex items-center justify-between gap-3 rounded-xl bg-slate-900/60 px-4 py-3 text-sm ring-1 ring-white/5 transition-colors hover:bg-slate-800/70"
                >
                  <span className="truncate text-slate-200">{challengeItems(config).join(' · ')}</span>
                  <span className="shrink-0 text-xs text-slate-500">
                    {r.by && `by ${r.by} · `}
                    {new Date(r.at).toLocaleDateString()}
                  </span>
                </Link>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
