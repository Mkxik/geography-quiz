import type { FlagKind } from '../data/flagsData'
import type { KindSet } from '../lib/kinds'
import { Toggle } from './ui'

const LABEL: Record<FlagKind, string> = { country: 'Countries', territory: 'Territories', 'us-state': 'US states' }

/** Countries / territories / US states, in any combination. */
export function KindToggles({ value, onChange }: { value: KindSet; onChange: (value: KindSet) => void }) {
  return (
    <>
      {(Object.keys(LABEL) as FlagKind[]).map((kind) => (
        <Toggle key={kind} checked={value[kind]} onChange={(on) => onChange({ ...value, [kind]: on })}>
          {LABEL[kind]}
        </Toggle>
      ))}
    </>
  )
}
