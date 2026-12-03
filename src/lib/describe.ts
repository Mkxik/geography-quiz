import { KIND_LABEL, type Country } from '../data/flagsData'

/** Second line under a name: "United Kingdom" for Bermuda, "US state" for Texas, null for countries. */
export function describe(country: Country): string | null {
  if (country.kind === 'country') return null
  return country.kind === 'us-state' ? KIND_LABEL['us-state'] : (country.sovereign ?? KIND_LABEL.territory)
}
