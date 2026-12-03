import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { FlagImage } from '../components/FlagImage'
import { allFlags, CONTINENTS, SOVEREIGN_COUNT, TERRITORY_COUNT, usStates } from '../data/flagsData'
import { doppelgangerGroups } from '../lib/groups'

const flagById = new Map(allFlags.map((c) => [c.id, c]))
/** A flag for the previews; `at` positions it (absolute) inside the preview. */
const Flag = ({ id, className = '', at }: { id: string; className?: string; at?: string }) => {
  const img = <FlagImage src={flagById.get(id)!.flagUrl} alt="" eager className={className} />
  return at ? <span className={`absolute ${at}`}>{img}</span> : img
}

interface Mode {
  to: string
  title: string
  tag: string
  icon: string
  description: string
  points: string[]
  accent: string
  preview: ReactNode
}

const MODES: Mode[] = [
  {
    to: '/challenge',
    title: 'Challenge friends',
    tag: 'New · Multiplayer',
    icon: '⚔️',
    description: 'Make a link, send it to friends and compete on exactly the same round. Live standings for every link.',
    points: ['Map Quiz, Name the flags or Doppelgängers', 'Same flags, same order for everyone', 'First saved result counts'],
    accent: 'from-orange-500/30 ring-orange-400/30',
    preview: <ChallengePreview />,
  },
  {
    to: '/map',
    title: 'Map Quiz',
    tag: 'Globe',
    icon: '🌐',
    description: 'Find flags and names on a 3D globe. Zoom in for the tiny ones, or name the flag first and then place it.',
    points: ['Flag → map · Flag → name + map · Name → map', 'Countries, territories and US states', 'Hints: region, 3 nearby places, facts'],
    accent: 'from-teal-500/30 ring-teal-400/30',
    preview: <GlobePreview />,
  },
  {
    to: '/random',
    title: 'Random Flags',
    tag: 'Timed',
    icon: '🎲',
    description: 'A random set of flags from the groups you pick. Choose a time level and beat the clock.',
    points: ['10 to 100 flags', 'Countries, territories and US states', 'Five time levels · optional speed typing'],
    accent: 'from-amber-500/30 ring-amber-400/30',
    preview: <RandomPreview />,
  },
  {
    to: '/classic',
    title: 'Classic Type',
    tag: 'Typing',
    icon: '⌨️',
    description: 'Every flag of a region, one at a time. Type the name; small typos and aliases are forgiven.',
    points: ['The whole world, one continent or the US states', 'Region, capital, letter and 4-choice hints', 'Optional time limit'],
    accent: 'from-sky-500/30 ring-sky-400/30',
    preview: <ClassicPreview />,
  },
  {
    to: '/continents',
    title: 'Continent Clicker',
    tag: 'Grid',
    icon: '🗺️',
    description: 'Pick a continent, then find each named flag in its grid as fast as you can.',
    points: [`${CONTINENTS.length} continents`, 'Speed and streak bonuses', 'Narrow to 4 and flag color hints'],
    accent: 'from-emerald-500/30 ring-emerald-400/30',
    preview: <ContinentsPreview />,
  },
  {
    to: '/doppelgangers',
    title: 'Doppelgängers',
    tag: 'Hardcore',
    icon: '👯',
    description: 'Lookalike flags side by side. Chad or Romania? Slovakia or Slovenia? Indonesia or Monaco?',
    points: [`${doppelgangerGroups.length} lookalike groups`, '2 to 6 flags per question', '10, 25, 50 or all questions · 50/50 hint'],
    accent: 'from-rose-500/30 ring-rose-400/30',
    preview: <DoppelPreview />,
  },
  {
    to: '/learn',
    title: 'Learn',
    tag: 'Flashcards',
    icon: '🎓',
    description: 'Spaced-repetition flashcards that bring back the flags you miss, plus a browsable gallery.',
    points: ['Leitner boxes, saved in your browser', 'Decks: countries, territories, US states, everything', 'Gallery with capitals and regions'],
    accent: 'from-fuchsia-500/30 ring-fuchsia-400/30',
    preview: <LearnPreview />,
  },
  {
    to: '/explorer',
    title: 'Color & Feature Explorer',
    tag: 'Browse',
    icon: '🔎',
    description: 'A gallery you can filter by colors and by symbols like stars, crescents and crosses.',
    points: ['Colors: all of, any of, only these', 'Stars, crescents, crosses, eagles…', 'By continent and name'],
    accent: 'from-violet-500/30 ring-violet-400/30',
    preview: <ExplorerPreview />,
  },
]

export default function Home() {
  return (
    <div className="animate-fade-in">
      <section className="mb-10 text-center sm:mb-14">
        <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-sky-400">Geography quiz</p>
        <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-6xl">
          Flags of the{' '}
          <span className="bg-gradient-to-r from-sky-400 via-violet-400 to-rose-400 bg-clip-text text-transparent">World</span>
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-slate-400">
          {SOVEREIGN_COUNT} countries, {TERRITORY_COUNT} territories and home nations, and all {usStates.length} US states. Play alone,
          climb the leaderboard or challenge your friends.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3 text-sm">
          <span className="rounded-full bg-slate-900 px-3 py-1 text-slate-300 ring-1 ring-white/10">{allFlags.length} flags</span>
          <span className="rounded-full bg-slate-900 px-3 py-1 text-slate-300 ring-1 ring-white/10">{CONTINENTS.length} continents</span>
          <span className="rounded-full bg-slate-900 px-3 py-1 text-slate-300 ring-1 ring-white/10">
            {doppelgangerGroups.length} lookalike groups
          </span>
          <Link to="/leaderboard" className="rounded-full bg-amber-500/15 px-3 py-1 font-medium text-amber-200 ring-1 ring-amber-400/40 hover:bg-amber-500/25">
            🏆 Leaderboard
          </Link>
        </div>
      </section>

      <section className="flex flex-col gap-4">
        {MODES.map((mode, i) => (
          <Link
            key={mode.to}
            to={mode.to}
            style={{ animationDelay: `${i * 60}ms` }}
            className="group grid animate-fade-in overflow-hidden rounded-2xl bg-slate-900/60 ring-1 ring-white/10 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-2xl hover:shadow-black/40 hover:ring-white/20 sm:grid-cols-[16rem_1fr] lg:grid-cols-[20rem_1fr]"
          >
            <div
              className={`relative flex min-h-44 items-center justify-center overflow-hidden bg-gradient-to-br ${mode.accent} to-slate-950/40 p-5 ring-1 ring-inset`}
              aria-hidden
            >
              <div className="transition-transform duration-500 group-hover:scale-105">{mode.preview}</div>
            </div>
            <div className="flex flex-col p-5 sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">{mode.tag}</div>
                  <h2 className="mt-1 text-xl font-bold text-white">
                    <span className="mr-2" aria-hidden>
                      {mode.icon}
                    </span>
                    {mode.title}
                  </h2>
                </div>
                <span className="text-2xl text-slate-500 transition-transform duration-300 group-hover:translate-x-1 group-hover:text-white">→</span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">{mode.description}</p>
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {mode.points.map((p) => (
                  <li key={p} className="rounded-full bg-slate-950/50 px-2.5 py-1 text-xs text-slate-300 ring-1 ring-white/10">
                    {p}
                  </li>
                ))}
              </ul>
            </div>
          </Link>
        ))}
      </section>
    </div>
  )
}

// Small static previews, one per mode.

function ChallengePreview() {
  const rows = [
    ['🥇', 'Anna', '1,480'],
    ['🥈', 'You', '1,320'],
    ['🥉', 'Tom', '990'],
  ]
  return (
    <div className="w-52 rounded-xl bg-slate-950/70 p-3 text-xs ring-1 ring-white/10">
      <div className="mb-2 flex items-center gap-1.5 truncate rounded-lg bg-slate-900 px-2 py-1 font-mono text-[10px] text-sky-300">🔗 …/#/c/m.flag.10…</div>
      {rows.map(([medal, name, pts]) => (
        <div key={name} className={`flex items-center justify-between rounded-md px-2 py-1 ${name === 'You' ? 'bg-sky-500/15 text-sky-200' : 'text-slate-200'}`}>
          <span>
            {medal} {name}
          </span>
          <span className="font-bold tabular-nums text-amber-300">{pts}</span>
        </div>
      ))}
    </div>
  )
}

function GlobePreview() {
  return (
    <div className="relative">
      <svg viewBox="0 0 120 120" className="h-36 w-36 drop-shadow-2xl">
        <defs>
          <radialGradient id="home-globe" cx="35%" cy="30%" r="75%">
            <stop offset="0%" stopColor="#1e3a5f" />
            <stop offset="100%" stopColor="#0b1730" />
          </radialGradient>
        </defs>
        <circle cx="60" cy="60" r="56" fill="url(#home-globe)" stroke="rgba(148,163,184,.35)" />
        {[-36, -18, 0, 18, 36].map((y) => (
          <ellipse key={y} cx="60" cy={60 + y} rx={Math.sqrt(56 * 56 - y * y)} ry={4} fill="none" stroke="rgba(148,163,184,.12)" />
        ))}
        {[16, 32, 48].map((rx) => (
          <ellipse key={rx} cx="60" cy="60" rx={rx} ry="56" fill="none" stroke="rgba(148,163,184,.12)" />
        ))}
        <path d="M30 40 q10 -10 22 -4 q8 6 4 16 q-6 8 -14 6 q-10 -2 -12 -18z M64 30 q14 -4 22 6 q4 10 -4 14 q-10 2 -16 -4 q-6 -8 -2 -16z M58 66 q12 -2 18 8 q2 14 -8 20 q-8 2 -10 -8 q-2 -10 0 -20z" fill="#334155" />
        <path d="M64 30 q14 -4 22 6 q4 10 -4 14 q-10 2 -16 -4 q-6 -8 -2 -16z" fill="#22c55e" opacity=".85" />
      </svg>
      <Flag id="ch" at="-right-5 -top-1" className="h-9 w-9" />
      <span className="absolute left-[60%] top-[28%] text-lg">📍</span>
    </div>
  )
}

function RandomPreview() {
  return (
    <div className="relative h-32 w-48">
      <Flag id="bm" at="left-0 top-7 -rotate-12" className="h-16 w-24" />
      <Flag id="us-tx" at="left-12 top-1 rotate-3" className="h-16 w-24" />
      <Flag id="fo" at="left-24 top-8 rotate-12" className="h-16 w-24" />
      <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-slate-950/80 px-2.5 py-1 text-xs font-bold tabular-nums text-rose-300 ring-1 ring-white/10">
        ⏱ 0:42
      </span>
    </div>
  )
}

function ClassicPreview() {
  return (
    <div className="flex w-48 flex-col items-center gap-2">
      <Flag id="br" className="h-20 w-30" />
      <div className="w-full rounded-lg bg-slate-950/80 px-3 py-1.5 text-sm text-white ring-2 ring-sky-400">
        Braz<span className="animate-pulse text-sky-300">▍</span>
      </div>
    </div>
  )
}

function ContinentsPreview() {
  const ids = ['ke', 'gh', 'ng', 'et', 'sn', 'ma']
  return (
    <div className="grid grid-cols-3 gap-2">
      {ids.map((id) => (
        <Flag key={id} id={id} className={`h-10 w-14 ${id === 'gh' ? 'ring-2 ring-emerald-400' : 'opacity-80'}`} />
      ))}
    </div>
  )
}

function DoppelPreview() {
  return (
    <div className="flex items-center gap-3">
      <Flag id="td" className="h-16 w-24" />
      <span className="text-lg font-bold text-rose-300">?</span>
      <Flag id="ro" className="h-16 w-24" />
    </div>
  )
}

function LearnPreview() {
  return (
    <div className="relative">
      <div className="absolute inset-0 translate-x-2 translate-y-2 rotate-3 rounded-xl bg-slate-800/80 ring-1 ring-white/10" />
      <div className="relative flex w-44 flex-col items-center gap-2 rounded-xl bg-slate-900 p-4 ring-1 ring-white/10">
        <Flag id="gb-sct" className="h-14 w-20" />
        <span className="text-sm font-semibold text-white">Scotland</span>
        <span className="rounded-full bg-fuchsia-500/20 px-2 py-0.5 text-[10px] font-semibold text-fuchsia-200">Box 3 of 5</span>
      </div>
    </div>
  )
}

function ExplorerPreview() {
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex gap-1.5">
        {['#ef4444', '#ffffff', '#22c55e', '#3b82f6', '#facc15'].map((c) => (
          <span key={c} className="h-5 w-5 rounded-full ring-2 ring-slate-950" style={{ background: c }} />
        ))}
      </div>
      <div className="flex gap-2">
        <Flag id="tr" className="h-10 w-14" />
        <Flag id="np" className="h-10 w-10" />
        <Flag id="kz" className="h-10 w-14" />
      </div>
      <span className="text-xs text-slate-300">⭐ stars · ☪ crescents · ✚ crosses</span>
    </div>
  )
}
