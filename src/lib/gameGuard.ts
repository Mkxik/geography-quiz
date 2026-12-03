import { createContext, useContext, useEffect } from 'react'

/**
 * Whether a game is running on the current page. While one is, leaving the page (header links,
 * Back, reload) asks for confirmation first; Layout provides the context and does the asking.
 */
export interface GameGuard {
  active: boolean
  setActive: (active: boolean) => void
}

export const GameGuardContext = createContext<GameGuard>({ active: false, setActive: () => {} })

export const useGameGuard = () => useContext(GameGuardContext)

/** Call from a game component: the game counts as running while `running` is true. */
export function useGameRunning(running: boolean) {
  const { setActive } = useGameGuard()
  useEffect(() => {
    if (!running) return
    setActive(true)
    return () => setActive(false)
  }, [running, setActive])
}
