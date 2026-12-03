export type TimeLevel = 'relaxed' | 'easy' | 'medium' | 'hard' | 'expert'

export const TIME_LEVELS: { id: TimeLevel; label: string; secondsPerFlag: number | null; hint: string }[] = [
  { id: 'relaxed', label: 'Relaxed', secondsPerFlag: null, hint: 'No limit, stopwatch only' },
  { id: 'easy', label: 'Easy', secondsPerFlag: 20, hint: '20 s per flag' },
  { id: 'medium', label: 'Medium', secondsPerFlag: 10, hint: '10 s per flag' },
  { id: 'hard', label: 'Hard', secondsPerFlag: 6, hint: '6 s per flag' },
  { id: 'expert', label: 'Expert', secondsPerFlag: 3, hint: '3 s per flag' },
]

/**
 * Total time budget for a round, in ms. `factor` stretches it for slower modes
 * (clicking on a globe takes longer than typing a name). null = no limit.
 */
export function timeBudgetMs(level: TimeLevel, flags: number, factor = 1): number | null {
  const perFlag = TIME_LEVELS.find((l) => l.id === level)?.secondsPerFlag
  return perFlag == null ? null : Math.round(perFlag * factor * flags * 1000)
}

export function formatTime(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const s = totalSeconds % 60
  const mmss = `${String(m).padStart(h ? 2 : 1, '0')}:${String(s).padStart(2, '0')}`
  return h ? `${h}:${mmss}` : mmss
}

export interface BestResult {
  score: number
  total: number
  timeMs: number
  date: string
}

const BEST_PREFIX = 'gq:best:'

/** Best result per game configuration. localStorage can throw (private mode), so every access is guarded. */
export function readBest(key: string): BestResult | null {
  try {
    const raw = localStorage.getItem(BEST_PREFIX + key)
    return raw ? (JSON.parse(raw) as BestResult) : null
  } catch {
    return null
  }
}

/** Saves the result when it beats the stored one (higher score, then faster). Returns true for a new best. */
export function saveBest(key: string, result: Omit<BestResult, 'date'>): boolean {
  const previous = readBest(key)
  const better =
    !previous ||
    result.score > previous.score ||
    (result.score === previous.score && result.timeMs < previous.timeMs)
  if (!better || result.score === 0) return false
  try {
    localStorage.setItem(BEST_PREFIX + key, JSON.stringify({ ...result, date: new Date().toISOString() }))
  } catch {
    return false
  }
  return true
}
