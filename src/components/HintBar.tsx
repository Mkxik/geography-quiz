export interface Hint {
  id: string
  icon: string
  label: string
  /** Points it costs (positive number). */
  cost: number
  disabled?: boolean
  onUse: () => void
}

/** Row of paid hints under a short label saying what they are. Points can go below zero. */
export function HintBar({ hints, align = 'center', className = '' }: { hints: Hint[]; align?: 'center' | 'start'; className?: string }) {
  if (!hints.length) return null
  const justify = align === 'start' ? 'justify-start' : 'justify-center'
  const text = align === 'start' ? 'text-left' : 'text-center'
  return (
    <div className={className} role="group" aria-label="Hints">
      <p className={`mb-1.5 text-[11px] leading-snug text-slate-500 ${text}`}>
        <span className="font-semibold uppercase tracking-wider text-violet-300/80">💡 Hints</span> · stuck? Each one costs
        points and your score can go below zero
      </p>
      <div className={`flex flex-wrap gap-1.5 ${justify}`}>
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
    </div>
  )
}
