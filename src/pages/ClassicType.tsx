import { useMemo, useState } from 'react'
import { TimeLevelSelect } from '../components/TimeLevelSelect'
import { TypedGame } from '../components/TypedGame'
import { PageHeader, Select, Toggle } from '../components/ui'
import { CONTINENTS, flagsData, usStates, type Continent } from '../data/flagsData'
import type { TimeLevel } from '../lib/timing'

type Scope = 'All' | Continent | 'US states'

const SCOPE_OPTIONS = [
  { value: 'All' as Scope, label: 'All regions' },
  ...CONTINENTS.map((c) => ({ value: c as Scope, label: c })),
  { value: 'US states' as Scope, label: '🇺🇸 US states' },
]

export default function ClassicType() {
  const [scope, setScope] = useState<Scope>('All')
  const [includeTerritories, setIncludeTerritories] = useState(true)
  const [speedTyping, setSpeedTyping] = useState(false)
  const [level, setLevel] = useState<TimeLevel>('relaxed')
  const [round, setRound] = useState(0)

  const universe = useMemo(
    () => (scope === 'US states' ? usStates : flagsData.filter((c) => includeTerritories || !c.isTerritory)),
    [scope, includeTerritories],
  )
  const pool = useMemo(
    () => (scope === 'All' || scope === 'US states' ? universe : universe.filter((c) => c.continent === scope)),
    [scope, universe],
  )

  return (
    <div className="animate-fade-in">
      <PageHeader title="Classic Type" subtitle="Name every flag of a region. Aliases and small typos are accepted.">
        <Select value={scope} onChange={setScope} options={SCOPE_OPTIONS} label="Region" />
        {scope !== 'US states' && (
          <Toggle checked={includeTerritories} onChange={setIncludeTerritories}>
            Territories
          </Toggle>
        )}
        <Toggle checked={speedTyping} onChange={setSpeedTyping}>
          ⚡ Speed typing
        </Toggle>
        <TimeLevelSelect value={level} onChange={setLevel} />
      </PageHeader>
      <TypedGame
        key={`${scope}-${includeTerritories}-${speedTyping}-${level}-${round}`}
        pool={pool}
        universe={universe}
        level={level}
        speedTyping={speedTyping}
        bestKey={`classic:${scope}:${includeTerritories ? 'all' : 'sovereign'}:${speedTyping ? 'speed' : 'type'}:${level}`}
        onRestart={() => setRound((r) => r + 1)}
      />
    </div>
  )
}
