import type { ReactNode } from 'react'
import { useEndGameConfirm } from '../hooks/useEndGameConfirm'
import { useGameGuard } from '../lib/gameGuard'
import { Button } from './ui'

/** Settings card shown before a game. Settings cannot change once the game has started. */
export function SetupPanel({
  children,
  onStart,
  disabled = false,
  note,
  startLabel = '▶ Start game',
  title = 'Game settings',
  description = 'Choose how you want to play. The settings are locked once the game starts.',
}: {
  children: ReactNode
  onStart: () => void
  disabled?: boolean
  startLabel?: string
  title?: string
  description?: string
  /** Line under the settings, e.g. how many flags the round will have. */
  note?: ReactNode
}) {
  return (
    <div className="mx-auto max-w-3xl animate-fade-in rounded-3xl bg-slate-900/60 p-6 ring-1 ring-white/10 sm:p-8">
      <h2 className="text-lg font-bold text-white">{title}</h2>
      <p className="mt-1 text-sm text-slate-400">{description}</p>
      <div className="mt-6 flex flex-col gap-5">{children}</div>
      <div className="mt-8 flex flex-col items-center gap-3 border-t border-white/5 pt-6 sm:flex-row sm:justify-between">
        <div className="text-sm text-slate-400">{note}</div>
        <Button variant="primary" onClick={onStart} disabled={disabled} className="w-full px-8 text-base sm:w-auto">
          {startLabel}
        </Button>
      </div>
    </div>
  )
}

/** One labelled group of options in the settings card. */
export function SetupField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

/**
 * The chosen settings, read-only, while playing; plus a button back to the settings that asks for
 * confirmation while the round is still running.
 */
export function SettingsSummary({ items, onEnd }: { items: string[]; onEnd: () => void }) {
  const { active } = useGameGuard()
  const { request, dialog } = useEndGameConfirm()
  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5" aria-label="Settings for this game">
        {items.map((item) => (
          <span key={item} className="rounded-full bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-300 ring-1 ring-white/10">
            {item}
          </span>
        ))}
        <Button variant="ghost" className="!px-3 !py-1.5 text-xs" onClick={() => request(onEnd)}>
          {active ? '✕ End game' : '⚙ Change settings'}
        </Button>
      </div>
      {dialog}
    </>
  )
}
