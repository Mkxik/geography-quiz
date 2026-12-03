/**
 * Shared leaderboard: scores live in a Supabase table (supabase/schema.sql), read and written
 * through its REST API with the public key. Without VITE_SUPABASE_URL / VITE_SUPABASE_KEY the
 * scores stay in this browser only, so the app still works locally.
 */

export type LeaderboardGame = 'classic' | 'random' | 'map' | 'continents' | 'doppelgangers' | 'challenge'

export interface ScoreRow {
  id?: number
  created_at?: string
  game: LeaderboardGame
  /** Exact configuration, e.g. "map:flag:c:10:type:relaxed" or "challenge:<code>". */
  board: string
  /** The same configuration in words, for people. */
  board_label: string
  player: string
  points: number
  correct: number
  total: number
  time_ms: number
}

export const GAME_LABEL: Record<LeaderboardGame, string> = {
  classic: '⌨️ Classic',
  random: '🎲 Random',
  map: '🌐 Map Quiz',
  continents: '🗺️ Continents',
  doppelgangers: '👯 Doppelgängers',
  challenge: '⚔️ Challenges',
}

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL?.replace(/\/+$/, '')
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY
export const isShared = Boolean(SUPABASE_URL && SUPABASE_KEY)

export const MAX_PLAYER_LENGTH = 24
const PLAYER_KEY = 'gq:player'
const LOCAL_KEY = 'gq:scores:v1'
/** Fired on window after a score is saved, so open standings can refresh. */
export const SCORE_SAVED_EVENT = 'gq:score-saved'

/** The game a board belongs to; Continent Clicker boards keep their older "clicker:" prefix. */
export function gameOf(board: string): LeaderboardGame {
  const prefix = board.split(':')[0]
  return (prefix === 'clicker' ? 'continents' : prefix) as LeaderboardGame
}

export function readPlayer(): string {
  return localStorage.getItem(PLAYER_KEY) ?? ''
}

export function cleanPlayer(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, MAX_PLAYER_LENGTH)
}

export function rememberPlayer(name: string) {
  if (name) localStorage.setItem(PLAYER_KEY, name)
}

export async function submitScore(input: ScoreRow): Promise<ScoreRow> {
  // The table stores whole numbers; the round clock measures fractions of a millisecond.
  const row: ScoreRow = {
    ...input,
    player: cleanPlayer(input.player),
    points: Math.round(input.points),
    correct: Math.round(input.correct),
    total: Math.round(input.total),
    time_ms: Math.max(0, Math.round(input.time_ms)),
  }
  rememberPlayer(row.player)
  const saved = isShared ? await insertRemote(row) : insertLocal(row)
  window.dispatchEvent(new CustomEvent(SCORE_SAVED_EVENT, { detail: saved }))
  return saved
}

/** Best scores first (ties: faster first), for one board or for every board of a game. */
export async function topScores(filter: { board: string } | { game: LeaderboardGame }, limit = 500): Promise<ScoreRow[]> {
  if (isShared) return selectRemote(filter, limit)
  return readLocal()
    .filter((r) => ('board' in filter ? r.board === filter.board : r.game === filter.game))
    .sort(byRank)
    .slice(0, limit)
}

export function byRank(a: ScoreRow, b: ScoreRow): number {
  return b.points - a.points || a.time_ms - b.time_ms
}

/** One row per player (their best), in rank order. Names compare case-insensitively. */
export function bestPerPlayer(rows: ScoreRow[]): ScoreRow[] {
  const seen = new Set<string>()
  return [...rows].sort(byRank).filter((r) => {
    const key = r.player.toLocaleLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

async function insertRemote(row: ScoreRow): Promise<ScoreRow> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/scores`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY!, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: JSON.stringify(row),
  })
  if (!res.ok) throw new Error(`Could not save the score (HTTP ${res.status})`)
  const [saved] = (await res.json()) as ScoreRow[]
  return saved
}

async function selectRemote(filter: { board: string } | { game: LeaderboardGame }, limit: number): Promise<ScoreRow[]> {
  const params = new URLSearchParams({ select: '*', order: 'points.desc,time_ms.asc', limit: String(limit) })
  if ('board' in filter) params.set('board', `eq.${filter.board}`)
  else params.set('game', `eq.${filter.game}`)
  const res = await fetch(`${SUPABASE_URL}/rest/v1/scores?${params}`, { headers: { apikey: SUPABASE_KEY! } })
  if (!res.ok) throw new Error(`Could not load the leaderboard (HTTP ${res.status})`)
  return (await res.json()) as ScoreRow[]
}

function readLocal(): ScoreRow[] {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '[]') as ScoreRow[]
  } catch {
    return []
  }
}

function insertLocal(row: ScoreRow): ScoreRow {
  const rows = readLocal()
  const saved = { ...row, id: Date.now(), created_at: new Date().toISOString() }
  rows.push(saved)
  localStorage.setItem(LOCAL_KEY, JSON.stringify(rows.sort(byRank).slice(0, 1000)))
  return saved
}
