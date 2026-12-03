import { useState } from 'react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { useGameGuard } from '../lib/gameGuard'

export const END_GAME_TEXT = {
  title: 'End this game?',
  message: 'The round is still running. Your progress and points in it will be lost.',
  confirmLabel: 'End game',
  cancelLabel: 'Keep playing',
}

/**
 * Wraps an action that would throw away a running game (back to settings, restart): while a game
 * is running it asks first. Render `dialog` somewhere in the component.
 */
export function useEndGameConfirm() {
  const { active } = useGameGuard()
  const [pending, setPending] = useState<(() => void) | null>(null)

  const request = (action: () => void) => {
    if (active) setPending(() => action)
    else action()
  }

  const dialog = pending ? (
    <ConfirmDialog
      {...END_GAME_TEXT}
      onConfirm={() => {
        setPending(null)
        pending()
      }}
      onCancel={() => setPending(null)}
    />
  ) : null

  return { request, dialog }
}
