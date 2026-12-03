import { CAPITALS } from '../data/capitals'
import type { Country } from '../data/flagsData'
import regions from '../data/regions.json'

const REGIONS = regions as Record<string, { sub?: string; pop?: number }>

/** UN subregion ("Eastern Africa"), US census division for states, continent as a fallback. */
export function regionOf(c: Country): string {
  return REGIONS[c.id]?.sub ?? c.continent
}

export function capitalOf(c: Country): string | undefined {
  return CAPITALS[c.id]
}

export function populationOf(c: Country): number | undefined {
  return REGIONS[c.id]?.pop
}

export function formatPopulation(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)} billion`
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)} million`
  if (n >= 1e3) return `${Math.round(n / 1e3)} thousand`
  return String(n)
}

/** "B _ _ _ _ _ _" with the first `letters` letters shown; spaces and punctuation always shown. */
export function letterPattern(name: string, letters: number): string {
  let shown = 0
  return [...name]
    .map((ch) => {
      if (!/\p{L}/u.test(ch)) return ch === ' ' ? ' ' : ch
      shown++
      return shown <= letters ? ch : '_'
    })
    .join(' ')
}

export function letterCount(name: string): number {
  return [...name].filter((ch) => /\p{L}/u.test(ch)).length
}
