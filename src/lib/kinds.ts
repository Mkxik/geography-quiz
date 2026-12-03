import type { FlagKind } from '../data/flagsData'

/** Which groups of flags a game uses: countries, territories, US states, in any combination. */
export type KindSet = Record<FlagKind, boolean>

/** Short stable key for best-result storage, e.g. "ct" = countries + territories. */
export function kindKey(value: KindSet): string {
  return `${value.country ? 'c' : ''}${value.territory ? 't' : ''}${value['us-state'] ? 's' : ''}`
}
