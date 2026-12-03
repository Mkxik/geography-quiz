import { TIME_LEVELS, type TimeLevel } from '../lib/timing'
import { Select } from './ui'

const OPTIONS = TIME_LEVELS.map((l) => ({ value: l.id, label: `⏱ ${l.label} · ${l.hint}` }))

export function TimeLevelSelect({ value, onChange }: { value: TimeLevel; onChange: (level: TimeLevel) => void }) {
  return <Select value={value} onChange={onChange} options={OPTIONS} label="Time limit" />
}
