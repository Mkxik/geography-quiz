import { useMemo, useState } from 'react'
import { KindToggles } from '../components/KindToggles'
import { TimeLevelSelect } from '../components/TimeLevelSelect'
import { TypedGame } from '../components/TypedGame'
import { PageHeader, Select, Toggle } from '../components/ui'
import { allFlags } from '../data/flagsData'
import { kindKey, type KindSet } from '../lib/kinds'
import type { TimeLevel } from '../lib/timing'

const COUNTS = [10, 20, 30, 50, 100] as const
const COUNT_OPTIONS = COUNTS.map((n) => ({ value: String(n), label: `${n} flags` }))

export default function RandomFlags() {
  const [count, setCount] = useState('20')
  const [kinds, setKinds] = useState<KindSet>({ country: true, territory: true, 'us-state': false })
  const [speedTyping, setSpeedTyping] = useState(false)
  const [level, setLevel] = useState<TimeLevel>('medium')
  const [round, setRound] = useState(0)

  const pool = useMemo(() => allFlags.filter((c) => kinds[c.kind]), [kinds])
  const n = Math.min(Number(count), pool.length)
  const poolKey = kindKey(kinds)

  return (
    <div className="animate-fade-in">
      <PageHeader title="Random Flags" subtitle={`${n} random flags out of ${pool.length}. Beat the clock.`}>
        <Select value={count} onChange={setCount} options={COUNT_OPTIONS} label="Number of flags" />
        <KindToggles value={kinds} onChange={setKinds} />
        <Toggle checked={speedTyping} onChange={setSpeedTyping}>
          ⚡ Speed typing
        </Toggle>
        <TimeLevelSelect value={level} onChange={setLevel} />
      </PageHeader>
      {n === 0 ? (
        <p className="text-center text-slate-400">Pick at least one group of flags.</p>
      ) : (
        <TypedGame
          key={`${poolKey}-${n}-${speedTyping}-${level}-${round}`}
          pool={pool}
          universe={pool}
          count={n}
          level={level}
          speedTyping={speedTyping}
          bestKey={`random:${poolKey}:${n}:${speedTyping ? 'speed' : 'type'}:${level}`}
          onRestart={() => setRound((r) => r + 1)}
        />
      )}
    </div>
  )
}
