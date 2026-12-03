import type { FlagKind } from '../data/flagsData'
import { kindKey, kindsLabel, type KindSet } from './kinds'
import { MAP_MODES, type MapMode } from './mapModes'
import { randomSeed } from './random'
import { TIME_LEVELS, timeLevelLabel, type TimeLevel } from './timing'

/**
 * A challenge is a game, its settings and a seed, all packed into the link
 * (#/c/m.flag.10.c.0.relaxed.k3j9x2). Everyone who opens it plays the same round; the results
 * share one leaderboard board, "challenge:<code>".
 */
export type ChallengeConfig =
  | { game: 'typed'; count: number; kinds: KindSet; speedTyping: boolean; level: TimeLevel; seed: string }
  | { game: 'map'; mode: MapMode; count: number; kinds: KindSet; speedTyping: boolean; level: TimeLevel; seed: string }
  | { game: 'doppelgangers'; length: number | 'all'; territories: boolean; seed: string }

export type ChallengeGame = ChallengeConfig['game']

export const CHALLENGE_GAMES: { value: ChallengeGame; label: string; hint: string }[] = [
  { value: 'typed', label: '⌨️ Name the flags', hint: 'Type the name of each flag.' },
  { value: 'map', label: '🌐 Map Quiz', hint: 'Find each place on the globe.' },
  { value: 'doppelgangers', label: '👯 Doppelgängers', hint: 'Pick the right flag among lookalikes.' },
]

const KIND_CODE: Record<FlagKind, string> = { country: 'c', territory: 't', 'us-state': 's' }
const SEED_RE = /^[a-z0-9]{4,16}$/

export function newSeed(): string {
  return randomSeed()
}

export function encodeChallenge(c: ChallengeConfig): string {
  switch (c.game) {
    case 'typed':
      return ['t', c.count, kindKey(c.kinds), c.speedTyping ? 1 : 0, c.level, c.seed].join('.')
    case 'map':
      return ['m', c.mode, c.count, kindKey(c.kinds), c.speedTyping ? 1 : 0, c.level, c.seed].join('.')
    case 'doppelgangers':
      return ['d', c.length, c.territories ? 1 : 0, c.seed].join('.')
  }
}

/** The challenge in a link, or null when the link is broken or edited into nonsense. */
export function decodeChallenge(code: string): ChallengeConfig | null {
  const parts = code.split('.')
  const kinds = (key: string): KindSet | null => {
    const set = Object.fromEntries((Object.keys(KIND_CODE) as FlagKind[]).map((k) => [k, key.includes(KIND_CODE[k])])) as KindSet
    return /^[cts]{1,3}$/.test(key) && Object.values(set).some(Boolean) ? set : null
  }
  const count = (s: string) => (/^\d{1,3}$/.test(s) && +s >= 1 && +s <= 100 ? +s : null)
  const level = (s: string) => (TIME_LEVELS.some((l) => l.id === s) ? (s as TimeLevel) : null)
  const seed = parts[parts.length - 1]
  if (!SEED_RE.test(seed)) return null

  if (parts[0] === 't' && parts.length === 6) {
    const [, n, k, s, l] = parts
    const c = count(n), ks = kinds(k), lv = level(l)
    if (c == null || !ks || !lv || !/^[01]$/.test(s)) return null
    return { game: 'typed', count: c, kinds: ks, speedTyping: s === '1', level: lv, seed }
  }
  if (parts[0] === 'm' && parts.length === 7) {
    const [, mode, n, k, s, l] = parts
    const c = count(n), ks = kinds(k), lv = level(l)
    if (!MAP_MODES.some((m) => m.value === mode) || c == null || !ks || !lv || !/^[01]$/.test(s)) return null
    return { game: 'map', mode: mode as MapMode, count: c, kinds: ks, speedTyping: mode === 'flag-name' && s === '1', level: lv, seed }
  }
  if (parts[0] === 'd' && parts.length === 4) {
    const [, len, t] = parts
    const length = len === 'all' ? 'all' : count(len)
    if (length == null || !/^[01]$/.test(t)) return null
    return { game: 'doppelgangers', length, territories: t === '1', seed }
  }
  return null
}

/** The settings in words, for chips and the leaderboard label. */
export function challengeItems(c: ChallengeConfig): string[] {
  switch (c.game) {
    case 'typed':
      return ['⌨️ Name the flags', `${c.count} flags`, kindsLabel(c.kinds), ...(c.speedTyping ? ['⚡ Speed typing'] : []), timeLevelLabel(c.level)]
    case 'map':
      return [
        MAP_MODES.find((m) => m.value === c.mode)!.label,
        `${c.count} places`,
        kindsLabel(c.kinds),
        ...(c.speedTyping ? ['⚡ Speed typing'] : []),
        timeLevelLabel(c.level),
      ]
    case 'doppelgangers':
      return ['👯 Doppelgängers', c.length === 'all' ? 'All questions' : `${c.length} questions`, c.territories ? 'With territories' : 'Countries only']
  }
}

export function challengeUrl(code: string, by: string): string {
  const base = `${location.origin}${location.pathname}`
  return `${base}#/c/${code}${by ? `?by=${encodeURIComponent(by)}` : ''}`
}

/** Challenges created or opened in this browser, newest first. */
export interface RecentChallenge {
  code: string
  by: string
  at: number
}

const RECENT_KEY = 'gq:challenges:v1'

export function recentChallenges(): RecentChallenge[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as RecentChallenge[]
  } catch {
    return []
  }
}

export function rememberChallenge(code: string, by: string) {
  const rest = recentChallenges().filter((c) => c.code !== code)
  localStorage.setItem(RECENT_KEY, JSON.stringify([{ code, by, at: Date.now() }, ...rest].slice(0, 20)))
}
