export interface Hint {
  id: string
  icon: string
  label: string
  /** Points it costs (positive number). */
  cost: number
  disabled?: boolean
  onUse: () => void
}

/** Row of paid hints. Costs are shown up front; points can go below zero. */
export function HintBar({ hints, className = '' }: { hints: Hint[]; className?: string }) {
  if (!hints.length) return null
  return (
    <div className={`flex flex-wrap justify-center gap-1.5 ${className}`}>
      {hints.map((h) => (
        <button
          key={h.id}
          type="button"
          onClick={h.onUse}
          disabled={h.disabled}
          title={`${h.label} (−${h.cost} points)`}
          className="inline-flex items-center gap-1.5 rounded-full bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-300 ring-1 ring-white/10 transition-colors hover:bg-violet-500/20 hover:text-white hover:ring-violet-400/50 disabled:cursor-default disabled:opacity-35 disabled:hover:bg-slate-800/80 disabled:hover:ring-white/10"
        >
          <span aria-hidden>{h.icon}</span>
          {h.label}
          <span className="text-rose-300">−{h.cost}</span>
        </button>
      ))}
    </div>
  )
}
