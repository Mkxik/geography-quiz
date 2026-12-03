import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { Country } from '../data/flagsData'
import { describe } from '../lib/describe'
import { capitalOf, letterCount, letterPattern, regionOf } from '../lib/facts'
import { acceptedNames, matchCountry, normalize } from '../lib/matching'
import { sample, shuffle } from '../lib/random'
import { HintBar, type Hint } from './HintBar'
import { Button } from './ui'

export type NameResult = 'exact' | 'fuzzy' | 'speed'

const NAME_HINT_COST = { region: 25, capital: 40, letter: 30, choices: 60 } as const

const SPEED_MIN_LETTERS = 3
const MAX_SUGGESTIONS = 6

/**
 * Text answer for "name this flag", shared by the typing games and the map quiz.
 *
 * Speed typing: after 3 letters a prefix that fits only one place in `universe` is completed
 * and submitted at once (right or wrong); a prefix that fits several shows them to pick from.
 * Hints charge points through `onHint`. Remount it (key = target id) for every flag.
 */
export function NameAnswer({
  target,
  universe,
  speedTyping,
  disabled = false,
  giveUpLabel = 'Skip',
  onCorrect,
  onWrong,
  onGiveUp,
  onHint,
}: {
  target: Country
  /** Every place the answer could be, so speed typing never narrows things down for the player. */
  universe: Country[]
  speedTyping: boolean
  disabled?: boolean
  giveUpLabel?: string
  onCorrect: (result: NameResult, typed: string) => void
  onWrong: (typed: string) => void
  onGiveUp: () => void
  onHint: (cost: number) => void
}) {
  const [input, setInput] = useState('')
  const [letters, setLetters] = useState(0)
  const [region, setRegion] = useState(false)
  const [capital, setCapital] = useState(false)
  const [choices, setChoices] = useState<Country[] | null>(null)
  const [wrongChoices, setWrongChoices] = useState<Set<string>>(() => new Set())
  const [rejected, setRejected] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const index = useMemo(() => universe.map((c) => ({ c, names: acceptedNames(c) })), [universe])
  const prefix = normalize(input)
  const suggestions = useMemo(() => {
    if (!speedTyping || prefix.length < SPEED_MIN_LETTERS) return []
    return index
      .filter(({ names }) => names.some((n) => n.startsWith(prefix)))
      .map(({ c }) => c)
      .sort((a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name))
  }, [index, prefix, speedTyping])

  useEffect(() => {
    if (!disabled) inputRef.current?.focus()
  }, [disabled])

  function commit(choice: Country) {
    if (choice.id === target.id) onCorrect('speed', choice.name)
    else reject(choice.name)
  }

  function reject(typed: string) {
    setRejected(typed)
    setInput('')
    onWrong(typed)
  }

  function handleChange(value: string) {
    setInput(value)
    setRejected(null)
    if (disabled) return
    if (matchCountry(value, target) === 'exact') {
      onCorrect('exact', value)
      return
    }
    const p = normalize(value)
    if (!speedTyping || p.length < SPEED_MIN_LETTERS) return
    const matches = index.filter(({ names }) => names.some((n) => n.startsWith(p)))
    if (matches.length === 1) commit(matches[0].c)
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (disabled || !input.trim()) return
    if (suggestions.length) {
      // A full name wins over a longer one it prefixes ("Niger" vs "Nigeria").
      const exact = suggestions.find((c) => acceptedNames(c).includes(prefix))
      commit(exact ?? suggestions[0])
      return
    }
    const result = matchCountry(input, target)
    if (result === 'none') reject(input)
    else onCorrect(result, input)
  }

  function pickChoice(choice: Country) {
    if (disabled || wrongChoices.has(choice.id)) return
    if (choice.id === target.id) onCorrect('exact', choice.name)
    else {
      setWrongChoices((s) => new Set(s).add(choice.id))
      onWrong(choice.name)
    }
  }

  const maxLetters = Math.max(0, letterCount(target.name) - 1)
  const hints: Hint[] = [
    {
      id: 'region',
      icon: '🌍',
      label: 'Region',
      cost: NAME_HINT_COST.region,
      disabled: disabled || region,
      onUse: () => {
        setRegion(true)
        onHint(NAME_HINT_COST.region)
      },
    },
    {
      id: 'capital',
      icon: '🏛',
      label: 'Capital',
      cost: NAME_HINT_COST.capital,
      disabled: disabled || capital || !capitalOf(target),
      onUse: () => {
        setCapital(true)
        onHint(NAME_HINT_COST.capital)
      },
    },
    {
      id: 'letter',
      icon: '🔤',
      label: letters ? 'Next letter' : 'First letter',
      cost: NAME_HINT_COST.letter,
      disabled: disabled || letters >= maxLetters,
      onUse: () => {
        setLetters((n) => n + 1)
        onHint(NAME_HINT_COST.letter)
      },
    },
    {
      id: 'choices',
      icon: '🔢',
      label: '4 choices',
      cost: NAME_HINT_COST.choices,
      disabled: disabled || !!choices,
      onUse: () => {
        setChoices(buildChoices(target, universe))
        onHint(NAME_HINT_COST.choices)
      },
    },
  ]

  return (
    <div>
      {(region || capital || letters > 0) && (
        <div className="mb-3 flex flex-col items-center gap-1 text-sm text-violet-200">
          {region && (
            <div>
              🌍 {regionOf(target)}
              {target.kind === 'territory' && target.sovereign && ` · ${target.sovereign}`}
              {target.kind === 'us-state' && ' · US state'}
            </div>
          )}
          {capital && <div>🏛 Capital: {capitalOf(target)}</div>}
          {letters > 0 && <div className="font-mono text-lg tracking-wide text-white">{letterPattern(target.name, letters)}</div>}
        </div>
      )}

      {choices && (
        <div className="mb-3 grid grid-cols-2 gap-2">
          {choices.map((c) => (
            <Button
              key={c.id}
              type="button"
              onClick={() => pickChoice(c)}
              disabled={disabled || wrongChoices.has(c.id)}
              className={wrongChoices.has(c.id) ? 'line-through' : ''}
            >
              {c.name}
            </Button>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => handleChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onGiveUp()
            if (e.key === 'Tab' && suggestions.length) {
              e.preventDefault()
              commit(suggestions[0])
            }
          }}
          disabled={disabled}
          placeholder={speedTyping ? '⚡ Type 3 letters…' : 'Type the name…'}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-label="Name"
          className="min-w-0 flex-1 rounded-xl bg-slate-950/80 px-4 py-3 text-lg text-white ring-1 ring-white/10 outline-none transition-shadow placeholder:text-slate-500 focus:ring-2 focus:ring-sky-400 disabled:opacity-60"
        />
        <div className="flex gap-2">
          <Button type="submit" variant="primary" disabled={disabled || !input.trim()} className="flex-1 sm:flex-none">
            Guess
          </Button>
          <Button type="button" onClick={onGiveUp} disabled={disabled} className="flex-1 sm:flex-none">
            {giveUpLabel}
          </Button>
        </div>
      </form>

      <div className="mt-2 min-h-7 text-center text-xs" aria-live="polite">
        {suggestions.length > 1 && !disabled ? (
          <div className="flex flex-wrap justify-center gap-1.5">
            {suggestions.slice(0, MAX_SUGGESTIONS).map((c, i) => (
              <button
                key={c.id}
                type="button"
                onClick={() => commit(c)}
                className="rounded-full bg-sky-500/10 px-2.5 py-1 font-medium text-sky-200 ring-1 ring-sky-400/40 hover:bg-sky-500/25"
              >
                {c.name}
                {c.kind === 'us-state' && <span className="text-sky-400/70"> · {describe(c)}</span>}
                {i === 0 && <kbd className="ml-1 font-mono text-[10px] text-sky-400/70">Tab</kbd>}
              </button>
            ))}
            {suggestions.length > MAX_SUGGESTIONS && <span className="py-1 text-slate-500">+{suggestions.length - MAX_SUGGESTIONS} more</span>}
          </div>
        ) : rejected ? (
          <span className="text-rose-300">✗ Not “{rejected}”</span>
        ) : speedTyping ? (
          <span className="text-slate-500">⚡ Speed typing: a unique 3-letter start is completed and submitted</span>
        ) : (
          <span className="text-slate-500">
            Exact names are accepted as you type · <kbd className="font-mono">Enter</kbd> checks close spellings ·{' '}
            <kbd className="font-mono">Esc</kbd> {giveUpLabel.toLowerCase()}
          </span>
        )}
      </div>

      <HintBar hints={hints} className="mt-2" />
    </div>
  )
}

/** Target + 3 decoys: lookalike flags first, then the same subregion, then the same continent. */
function buildChoices(target: Country, universe: Country[]): Country[] {
  const others = universe.filter((c) => c.id !== target.id)
  const tiers = [
    target.similarityGroup !== 'None' ? others.filter((c) => c.similarityGroup === target.similarityGroup) : [],
    others.filter((c) => regionOf(c) === regionOf(target)),
    others.filter((c) => c.continent === target.continent),
    others,
  ]
  const picked: Country[] = []
  for (const tier of tiers) {
    for (const c of shuffle(tier)) {
      if (picked.length === 3) break
      if (!picked.includes(c)) picked.push(c)
    }
  }
  return shuffle([target, ...sample(picked, 3)])
}
