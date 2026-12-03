import { formatTime } from '../lib/timing'
import { Stat } from './ui'

/** Countdown when there is a budget (turns red in the last 10 s), stopwatch otherwise. */
export function ClockStat({ elapsed, remaining }: { elapsed: number; remaining: number | null }) {
  if (remaining == null) return <Stat label="Time" value={formatTime(elapsed)} />
  const urgent = remaining <= 10_000
  return (
    <Stat
      label="Time left"
      value={<span className={urgent ? 'animate-pulse text-rose-400' : ''}>{formatTime(remaining)}</span>}
      tone={urgent ? 'bad' : 'default'}
    />
  )
}
