import { useMemo, useState } from 'react'
import { TimeLevelSelect } from '../components/TimeLevelSelect'
import { TypedGame } from '../components/TypedGame'
import { PageHeader, Select, Toggle } from '../components/ui'
import { CONTINENTS, flagsData, type Continent } from '../data/flagsData'
import type { TimeLevel } from '../lib/timing'

type Scope = 'All' | Continent

const SCOPE_OPTIONS = [
  { value: 'All' as Scope, label: 'All regions' },
  ...CONTINENTS.map((c) => ({ value: c as Scope, label: c })),
]

export default function ClassicType() {
  const [scope, setScope] = useState<Scope>('All')
  const [includeTerritories, setIncludeTerritories] = useState(true)
  const [level, setLevel] = useState<TimeLevel>('relaxed')
  const [round, setRound] = useState(0)

  const pool = useMemo(
    () => flagsData.filter((c) => (includeTerritories || !c.isTerritory) && (scope === 'All' || c.continent === scope)),
    [scope, includeTerritories],
  )

  return (
    <div className="animate-fade-in">
      <PageHeader title="Classic Type" subtitle="Name every flag of a region. Aliases and small typos are accepted.">
        <Select value={scope} onChange={setScope} options={SCOPE_OPTIONS} label="Region" />
        <Toggle checked={includeTerritories} onChange={setIncludeTerritories}>
          Territories
        </Toggle>
        <TimeLevelSelect value={level} onChange={setLevel} />
      </PageHeader>
      <TypedGame
        key={`${scope}-${includeTerritories}-${level}-${round}`}
        pool={pool}
        level={level}
        bestKey={`classic:${scope}:${includeTerritories ? 'all' : 'sovereign'}:${level}`}
        onRestart={() => setRound((r) => r + 1)}
      />
    </div>
  )
}
