import { useMemo, useState } from 'react'
import { TimeLevelSelect } from '../components/TimeLevelSelect'
import { TypedGame } from '../components/TypedGame'
import { PageHeader, Select, Toggle } from '../components/ui'
import { flagsData, usStates } from '../data/flagsData'
import type { TimeLevel } from '../lib/timing'

const COUNTS = [10, 20, 30, 50, 100] as const
const COUNT_OPTIONS = COUNTS.map((n) => ({ value: String(n), label: `${n} flags` }))

export default function RandomFlags() {
  const [count, setCount] = useState('20')
  const [countries, setCountries] = useState(true)
  const [territories, setTerritories] = useState(true)
  const [states, setStates] = useState(false)
  const [level, setLevel] = useState<TimeLevel>('medium')
  const [round, setRound] = useState(0)

  const pool = useMemo(
    () => [
      ...flagsData.filter((c) => (c.kind === 'country' ? countries : territories)),
      ...(states ? usStates : []),
    ],
    [countries, territories, states],
  )
  const n = Math.min(Number(count), pool.length)
  const poolKey = `${countries ? 'c' : ''}${territories ? 't' : ''}${states ? 's' : ''}`

  return (
    <div className="animate-fade-in">
      <PageHeader title="Random Flags" subtitle={`${n} random flags out of ${pool.length}. Beat the clock.`}>
        <Select value={count} onChange={setCount} options={COUNT_OPTIONS} label="Number of flags" />
        <Toggle checked={countries} onChange={setCountries}>
          Countries
        </Toggle>
        <Toggle checked={territories} onChange={setTerritories}>
          Territories
        </Toggle>
        <Toggle checked={states} onChange={setStates}>
          US states
        </Toggle>
        <TimeLevelSelect value={level} onChange={setLevel} />
      </PageHeader>
      {n === 0 ? (
        <p className="text-center text-slate-400">Pick at least one group of flags.</p>
      ) : (
        <TypedGame
          key={`${poolKey}-${n}-${level}-${round}`}
          pool={pool}
          count={n}
          level={level}
          bestKey={`random:${poolKey}:${n}:${level}`}
          onRestart={() => setRound((r) => r + 1)}
        />
      )}
    </div>
  )
}
