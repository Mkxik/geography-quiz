import { useMemo, useState } from 'react'
import { SettingsSummary, SetupField, SetupPanel } from '../components/GameSetup'
import { TimeLevelSelect } from '../components/TimeLevelSelect'
import { TypedGame } from '../components/TypedGame'
import { PageHeader, Select, Toggle } from '../components/ui'
import { CONTINENTS, flagsData, usStates, type Continent } from '../data/flagsData'
import { timeLevelLabel, type TimeLevel } from '../lib/timing'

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
  const [playing, setPlaying] = useState(false)
  const [round, setRound] = useState(0)

  const universe = useMemo(
    () => (scope === 'US states' ? usStates : flagsData.filter((c) => includeTerritories || !c.isTerritory)),
    [scope, includeTerritories],
  )
  const pool = useMemo(
    () => (scope === 'All' || scope === 'US states' ? universe : universe.filter((c) => c.continent === scope)),
    [scope, universe],
  )

  const summary = [
    SCOPE_OPTIONS.find((o) => o.value === scope)!.label,
    ...(scope !== 'US states' ? [includeTerritories ? 'With territories' : 'Countries only'] : []),
    ...(speedTyping ? ['⚡ Speed typing'] : []),
    timeLevelLabel(level),
  ]

  return (
    <div className="animate-fade-in">
      <PageHeader title="Classic Type" subtitle="Name every flag of a region. Aliases and small typos are accepted.">
        {playing && <SettingsSummary items={summary} onEnd={() => setPlaying(false)} />}
      </PageHeader>
      {playing ? (
        <TypedGame
          key={round}
          pool={pool}
          universe={universe}
          level={level}
          speedTyping={speedTyping}
          bestKey={`classic:${scope}:${includeTerritories ? 'all' : 'sovereign'}:${speedTyping ? 'speed' : 'type'}:${level}`}
          boardLabel={summary.join(' · ')}
          onRestart={() => setRound((r) => r + 1)}
          onChangeSettings={() => setPlaying(false)}
        />
      ) : (
        <SetupPanel
          onStart={() => {
            setRound((r) => r + 1)
            setPlaying(true)
          }}
          disabled={pool.length === 0}
          note={`${pool.length} flags to name`}
        >
          <SetupField label="Region">
            <Select value={scope} onChange={setScope} options={SCOPE_OPTIONS} label="Region" />
            {scope !== 'US states' && (
              <Toggle checked={includeTerritories} onChange={setIncludeTerritories}>
                Territories
              </Toggle>
            )}
          </SetupField>
          <SetupField label="Typing">
            <Toggle checked={speedTyping} onChange={setSpeedTyping}>
              ⚡ Speed typing (3 letters are enough, fewer points)
            </Toggle>
          </SetupField>
          <SetupField label="Time limit">
            <TimeLevelSelect value={level} onChange={setLevel} />
          </SetupField>
        </SetupPanel>
      )}
    </div>
  )
}
