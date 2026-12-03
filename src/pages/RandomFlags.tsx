import { useMemo, useState } from 'react'
import { SettingsSummary, SetupField, SetupPanel } from '../components/GameSetup'
import { KindToggles } from '../components/KindToggles'
import { TimeLevelSelect } from '../components/TimeLevelSelect'
import { TypedGame } from '../components/TypedGame'
import { PageHeader, Select, Toggle } from '../components/ui'
import { allFlags } from '../data/flagsData'
import { kindKey, kindsLabel, type KindSet } from '../lib/kinds'
import { timeLevelLabel, type TimeLevel } from '../lib/timing'

const COUNTS = [10, 20, 30, 50, 100] as const
const COUNT_OPTIONS = COUNTS.map((n) => ({ value: String(n), label: `${n} flags` }))

export default function RandomFlags() {
  const [count, setCount] = useState('20')
  const [kinds, setKinds] = useState<KindSet>({ country: true, territory: true, 'us-state': false })
  const [speedTyping, setSpeedTyping] = useState(false)
  const [level, setLevel] = useState<TimeLevel>('medium')
  const [playing, setPlaying] = useState(false)
  const [round, setRound] = useState(0)

  const pool = useMemo(() => allFlags.filter((c) => kinds[c.kind]), [kinds])
  const n = Math.min(Number(count), pool.length)
  const poolKey = kindKey(kinds)

  const summary = [`${n} flags`, kindsLabel(kinds), ...(speedTyping ? ['⚡ Speed typing'] : []), timeLevelLabel(level)]

  return (
    <div className="animate-fade-in">
      <PageHeader title="Random Flags" subtitle="Random flags from the groups you pick. Beat the clock.">
        {playing && <SettingsSummary items={summary} onEnd={() => setPlaying(false)} />}
      </PageHeader>
      {playing ? (
        <TypedGame
          key={round}
          pool={pool}
          universe={pool}
          count={n}
          level={level}
          speedTyping={speedTyping}
          bestKey={`random:${poolKey}:${n}:${speedTyping ? 'speed' : 'type'}:${level}`}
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
          disabled={n === 0}
          note={n === 0 ? 'Pick at least one group of flags.' : `${n} random flags out of ${pool.length}`}
        >
          <SetupField label="Flags">
            <Select value={count} onChange={setCount} options={COUNT_OPTIONS} label="Number of flags" />
            <KindToggles value={kinds} onChange={setKinds} />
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
