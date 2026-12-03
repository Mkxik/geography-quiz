import { useCallback, useRef, useState } from 'react'
import type { TimeLevel } from './timing'

/**
 * Points, shared by every game mode.
 *
 * Earned points (answers, speed, proximity, streaks, time left) are multiplied by the time
 * level and, in speed-typing mode, scaled down. Penalties (hints, wrong guesses, typos) are
 * never multiplied, so a round can end below zero.
 */
export type ScoreKind =
  | 'name'
  | 'location'
  | 'pick'
  | 'speed'
  | 'proximity'
  | 'streak'
  | 'timeBonus'
  | 'typo'
  | 'wrong'
  | 'hint'

export const SCORE_LABEL: Record<ScoreKind, string> = {
  name: 'Names',
  location: 'Locations',
  pick: 'Right picks',
  speed: 'Speed bonus',
  proximity: 'Close misses',
  streak: 'Streak bonus',
  timeBonus: 'Time left bonus',
  typo: 'Typos',
  wrong: 'Wrong answers',
  hint: 'Hints used',
}

const PENALTY_KINDS = new Set<ScoreKind>(['typo', 'wrong', 'hint'])

export const POINTS = {
  name: 100,
  location: 150,
  pick: 100,
  /** Speed bonus: full value when answered instantly, falling linearly to 0 at the window. */
  nameSpeed: { max: 100, windowMs: 12_000 },
  locationSpeed: { max: 100, windowMs: 20_000 },
  pickSpeed: { max: 50, windowMs: 8_000 },
  /** A missed click still earns points when it is within this many km. */
  proximity: { max: 100, km: 2_500 },
  streakStep: 10,
  streakMax: 50,
  /** Per second left on the clock when the round ends early. */
  timeBonusPerSecond: 3,
  typo: -15,
  wrongName: -10,
  wrongPick: -25,
} as const

export const LEVEL_MULTIPLIER: Record<TimeLevel, number> = {
  relaxed: 1,
  easy: 1.25,
  medium: 1.5,
  hard: 2,
  expert: 3,
}

/** Speed typing completes names after 3 letters, so it pays less. */
export const SPEED_TYPING_MULTIPLIER = 0.6

/** Monotonic clock for per-answer timings. */
export const now = () => performance.now()

export function speedBonus(ms: number, { max, windowMs }: { max: number; windowMs: number }): number {
  return Math.round(max * Math.max(0, 1 - ms / windowMs))
}

export function proximityPoints(km: number): number {
  return Math.round(POINTS.proximity.max * Math.max(0, 1 - km / POINTS.proximity.km))
}

export function streakBonus(streak: number): number {
  return Math.min(POINTS.streakMax, Math.max(0, streak - 1) * POINTS.streakStep)
}

export interface ScoreEntry {
  kind: ScoreKind
  points: number
}

export interface Scoreboard {
  total: number
  /** Sum per kind, in display order, zero kinds left out. */
  breakdown: ScoreEntry[]
  multiplier: number
  /** Latest change, for the floating "+120" next to the score. id changes on every add. */
  last: { points: number; id: number } | null
}

/**
 * Running score for one round. `add` applies the multiplier to earned points and returns
 * what was actually added, so callers can show it.
 */
export function useScore(multiplier: number) {
  const [entries, setEntries] = useState<ScoreEntry[]>([])
  const [last, setLast] = useState<Scoreboard['last']>(null)
  const nextId = useRef(0)

  const add = useCallback(
    (kind: ScoreKind, base: number) => {
      if (!base) return 0
      const points = PENALTY_KINDS.has(kind) ? -Math.abs(base) : Math.round(base * multiplier)
      setEntries((list) => [...list, { kind, points }])
      setLast({ points, id: ++nextId.current })
      return points
    },
    [multiplier],
  )

  const scoreboard = summarize(entries, multiplier, last)
  return { ...scoreboard, add }
}

function summarize(entries: ScoreEntry[], multiplier: number, last: Scoreboard['last']): Scoreboard {
  const sums = new Map<ScoreKind, number>()
  for (const e of entries) sums.set(e.kind, (sums.get(e.kind) ?? 0) + e.points)
  const breakdown = (Object.keys(SCORE_LABEL) as ScoreKind[])
    .filter((k) => sums.get(k))
    .map((kind) => ({ kind, points: sums.get(kind)! }))
  return { total: entries.reduce((s, e) => s + e.points, 0), breakdown, multiplier, last }
}

export function multiplierFor(level: TimeLevel, speedTyping = false): number {
  const m = LEVEL_MULTIPLIER[level] * (speedTyping ? SPEED_TYPING_MULTIPLIER : 1)
  return Math.round(m * 100) / 100
}
