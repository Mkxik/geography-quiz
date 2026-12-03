import { useEffect, useId, useRef } from 'react'
import { Button } from './ui'

/** Modal yes / no question. Esc or a click outside cancels; the safe choice has the focus. */
export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: {
  title: string
  message: string
  confirmLabel: string
  cancelLabel: string
  onConfirm: () => void
  onCancel: () => void
}) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const titleId = useId()

  useEffect(() => {
    cancelRef.current?.focus()
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        onCancel()
      }
      // Keep Enter / Space from reaching the game underneath; the focused button still gets its click.
      if (e.key === 'Enter' || e.key === ' ') e.stopPropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onCancel])

  return (
    <div
      className="fixed inset-0 z-50 flex animate-fade-in items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm animate-pop rounded-2xl bg-slate-900 p-6 shadow-2xl shadow-black/50 ring-1 ring-white/10"
      >
        <h2 id={titleId} className="text-lg font-bold text-white">
          {title}
        </h2>
        <p className="mt-2 text-sm text-slate-400">{message}</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button ref={cancelRef} onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button onClick={onConfirm} className="!bg-rose-500 !text-white hover:!bg-rose-400">
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}
