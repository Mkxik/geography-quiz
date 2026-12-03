import { useEffect, useMemo, useState } from 'react'
import { FlagImage } from '../components/FlagImage'
import { Button, Chip, PageHeader, ProgressBar, Select, Stat } from '../components/ui'
import { CONTINENTS, flagsData, usStates, type Continent, type Country } from '../data/flagsData'
import { describe } from '../lib/describe'
import { preload } from '../lib/feedback'
import { demote, loadBoxes, MASTERED_BOX, promote, saveBoxes, type Boxes } from '../lib/learning'
import { normalize } from '../lib/matching'
import { shuffle } from '../lib/random'

type Deck = 'countries' | 'territories' | 'states' | 'all'

const DECKS: { id: Deck; label: string; icon: string }[] = [
  { id: 'countries', label: 'Countries', icon: '🏳️' },
  { id: 'territories', label: 'Territories', icon: '🏝️' },
  { id: 'states', label: 'US states', icon: '🇺🇸' },
  { id: 'all', label: 'Everything', icon: '🌐' },
]

type Region = 'All' | Continent
const REGION_OPTIONS = [{ value: 'All' as Region, label: 'All regions' }, ...CONTINENTS.map((c) => ({ value: c as Region, label: c }))]

function deckFlags(deck: Deck, region: Region): Country[] {
  const base =
    deck === 'countries'
      ? flagsData.filter((c) => c.kind === 'country')
      : deck === 'territories'
        ? flagsData.filter((c) => c.kind === 'territory')
        : deck === 'states'
          ? usStates
          : [...flagsData, ...usStates]
  return deck === 'states' || region === 'All' ? base : base.filter((c) => c.continent === region)
}

export default function Learn() {
  const [deck, setDeck] = useState<Deck>('countries')
  const [region, setRegion] = useState<Region>('All')
  const [view, setView] = useState<'cards' | 'browse'>('cards')
  const [boxes, setBoxes] = useState<Boxes>(loadBoxes)
  const [session, setSession] = useState(0)

  const flags = useMemo(() => deckFlags(deck, region), [deck, region])
  const mastered = flags.filter((c) => (boxes[c.id] ?? 0) >= MASTERED_BOX).length
  const seen = flags.filter((c) => c.id in boxes).length

  function update(next: Boxes) {
    setBoxes(next)
    saveBoxes(next)
  }

  function resetDeck() {
    if (!confirm(`Reset learning progress for these ${flags.length} flags?`)) return
    const next = { ...boxes }
    for (const c of flags) delete next[c.id]
    update(next)
    setSession((s) => s + 1)
  }

  return (
    <div className="animate-fade-in">
      <PageHeader title="Learn" subtitle="Flashcards with spaced repetition. Flags you miss come back sooner.">
        {deck !== 'states' && <Select value={region} onChange={setRegion} options={REGION_OPTIONS} label="Region" />}
        <div className="flex rounded-xl bg-slate-900 p-1 ring-1 ring-white/10">
          {(['cards', 'browse'] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                view === v ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {v === 'cards' ? 'Flashcards' : 'Browse'}
            </button>
          ))}
        </div>
      </PageHeader>

      <div className="mb-6 flex flex-wrap gap-2">
        {DECKS.map((d) => (
          <Chip key={d.id} active={deck === d.id} onClick={() => setDeck(d.id)}>
            <span aria-hidden>{d.icon}</span>
            {d.label}
          </Chip>
        ))}
      </div>

      <div className="mb-4 grid grid-cols-3 gap-2 sm:max-w-md">
        <Stat label="Mastered" value={`${mastered}/${flags.length}`} tone="good" />
        <Stat label="Learning" value={seen - mastered} />
        <Stat label="New" value={flags.length - seen} />
      </div>
      <ProgressBar value={mastered} max={flags.length} />

      {flags.length === 0 ? (
        <p className="mt-10 text-center text-slate-400">No flags in this selection.</p>
      ) : view === 'cards' ? (
        <Flashcards
          key={`${deck}-${region}-${session}`}
          flags={flags}
          boxes={boxes}
          onUpdate={update}
          onReset={resetDeck}
          onNewSession={() => setSession((s) => s + 1)}
        />
      ) : (
        <Browse flags={flags} boxes={boxes} />
      )}
    </div>
  )
}

/** Weakest flags first: new and forgotten (box 0), then box 1, 2, ... Shuffled within a box. */
function buildQueue(flags: Country[], boxes: Boxes): Country[] {
  return shuffle(flags).sort((a, b) => (boxes[a.id] ?? -1) - (boxes[b.id] ?? -1))
}

const REQUEUE_GAP = 4

function Flashcards({
  flags,
  boxes,
  onUpdate,
  onReset,
  onNewSession,
}: {
  flags: Country[]
  boxes: Boxes
  onUpdate: (boxes: Boxes) => void
  onReset: () => void
  onNewSession: () => void
}) {
  const [queue, setQueue] = useState(() => buildQueue(flags, boxes))
  const [flipped, setFlipped] = useState(false)
  const [done, setDone] = useState(0)
  const current = queue[0] as Country | undefined

  useEffect(() => {
    preload(queue[1]?.flagUrl)
    preload(queue[2]?.flagUrl)
  }, [queue])

  function answer(knew: boolean) {
    if (!current) return
    onUpdate(knew ? promote(boxes, current.id) : demote(boxes, current.id))
    setFlipped(false)
    setDone((d) => d + 1)
    setQueue(([head, ...rest]) => {
      if (knew) return rest
      const copy = [...rest]
      copy.splice(Math.min(REQUEUE_GAP, copy.length), 0, head)
      return copy
    })
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        if (!flipped) setFlipped(true)
        else answer(true)
      } else if (flipped && (e.key === '1' || e.key === 'ArrowLeft')) answer(false)
      else if (flipped && (e.key === '2' || e.key === 'ArrowRight')) answer(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!current) {
    return (
      <div className="mx-auto mt-10 max-w-md animate-pop rounded-3xl bg-slate-900/60 p-8 text-center ring-1 ring-white/10">
        <div className="text-6xl">🎓</div>
        <h2 className="mt-4 text-2xl font-bold text-white">Deck complete</h2>
        <p className="mt-1 text-slate-400">{done} cards reviewed in this session.</p>
        <div className="mt-6 flex justify-center gap-2">
          <Button variant="primary" onClick={onNewSession}>
            Another round
          </Button>
          <Button variant="ghost" onClick={onReset}>
            Reset progress
          </Button>
        </div>
      </div>
    )
  }

  const box = boxes[current.id]
  const subtitle = describe(current)

  return (
    <div className="mx-auto mt-6 max-w-2xl">
      <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
        <span>
          {queue.length} left in this round · {done} reviewed
        </span>
        <span>{box == null ? 'New flag' : box >= MASTERED_BOX ? `★ Mastered (box ${box})` : `Box ${box}`}</span>
      </div>
      <button
        type="button"
        onClick={() => setFlipped((f) => !f)}
        className="block w-full rounded-3xl bg-slate-900/60 p-6 text-center ring-1 ring-white/10 transition-colors hover:bg-slate-900/80 sm:p-10"
      >
        <FlagImage key={current.id} src={current.flagUrl} eager className="mx-auto aspect-[3/2] w-full max-w-md" />
        <div className="mt-6 flex h-20 flex-col items-center justify-center" aria-live="polite">
          {flipped ? (
            <div className="animate-pop">
              <div className="text-3xl font-bold text-white">{current.name}</div>
              <div className="mt-1 text-sm text-slate-400">
                {[subtitle, current.continent].filter(Boolean).join(' · ')}
              </div>
              {current.aliases.length > 0 && (
                <div className="mt-1 text-xs text-slate-500">Also: {current.aliases.slice(0, 3).join(', ')}</div>
              )}
            </div>
          ) : (
            <span className="text-slate-400">
              Which flag is this? <span className="text-slate-500">(click or Space to reveal)</span>
            </span>
          )}
        </div>
      </button>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Button onClick={() => answer(false)} disabled={!flipped} className="py-3 ring-rose-400/40 hover:bg-rose-500/20">
          ✗ Again <kbd className="font-mono text-xs text-slate-400">1</kbd>
        </Button>
        <Button onClick={() => answer(true)} disabled={!flipped} variant="primary" className="py-3">
          ✓ Knew it <kbd className="font-mono text-xs text-slate-700">2</kbd>
        </Button>
      </div>
    </div>
  )
}

function Browse({ flags, boxes }: { flags: Country[]; boxes: Boxes }) {
  const [query, setQuery] = useState('')
  const [hideNames, setHideNames] = useState(false)
  const [revealed, setRevealed] = useState<Set<string>>(() => new Set())

  const q = normalize(query)
  const shown = q ? flags.filter((c) => [c.name, ...c.aliases].some((n) => normalize(n).includes(q))) : flags

  return (
    <div className="mt-6">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name…"
          aria-label="Search"
          className="min-w-0 flex-1 rounded-xl bg-slate-900 px-4 py-2.5 text-sm text-white ring-1 ring-white/10 outline-none placeholder:text-slate-500 focus:ring-2 focus:ring-sky-400"
        />
        <Button
          onClick={() => {
            setHideNames((h) => !h)
            setRevealed(new Set())
          }}
        >
          {hideNames ? '👁 Show names' : '🙈 Hide names (self-test)'}
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {shown.map((c) => {
          const visible = !hideNames || revealed.has(c.id)
          const isMastered = (boxes[c.id] ?? 0) >= MASTERED_BOX
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => hideNames && setRevealed((r) => new Set(r).add(c.id))}
              className="relative rounded-xl bg-slate-900/60 p-3 text-center ring-1 ring-white/5 transition-colors hover:bg-slate-800/70"
            >
              {isMastered && <span className="absolute top-1.5 right-2 text-xs text-amber-300" title="Mastered">★</span>}
              <FlagImage src={c.flagUrl} alt={visible ? `Flag of ${c.name}` : 'Flag'} className="aspect-[3/2] w-full" />
              <div className="mt-2 min-h-10 text-sm font-medium text-slate-200">
                {visible ? (
                  <>
                    {c.name}
                    {describe(c) && <div className="text-[11px] font-normal text-slate-500">{describe(c)}</div>}
                  </>
                ) : (
                  <span className="text-slate-500">?</span>
                )}
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
