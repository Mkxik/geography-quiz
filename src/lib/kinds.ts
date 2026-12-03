import type { FlagKind } from '../data/flagsData'

/** Which groups of flags a game uses: countries, territories, US states, in any combination. */
export type KindSet = Record<FlagKind, boolean>

/** Short stable key for best-result storage, e.g. "ct" = countries + territories. */
export function kindKey(value: KindSet): string {
  return `${value.country ? 'c' : ''}${value.territory ? 't' : ''}${value['us-state'] ? 's' : ''}`
}

export const KIND_GROUP_LABEL: Record<FlagKind, string> = {
  country: 'Countries',
  territory: 'Territories',
  'us-state': 'US states',
}

/** "Countries + US states", for the settings summary. */
export function kindsLabel(value: KindSet): string {
  return (Object.keys(KIND_GROUP_LABEL) as FlagKind[])
    .filter((k) => value[k])
    .map((k) => KIND_GROUP_LABEL[k])
    .join(' + ')
}
