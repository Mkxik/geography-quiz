import { useEffect, useLayoutEffect, useRef, useState } from 'react'

/**
 * Stopwatch that ticks every 200 ms while `running`. With a `budgetMs`, calls `onTimeUp`
 * once when the elapsed time reaches it. Returns elapsed and remaining time in ms.
 */
export function useGameClock({
  running,
  budgetMs,
  onTimeUp,
}: {
  running: boolean
  budgetMs: number | null
  onTimeUp?: () => void
}) {
  const [elapsed, setElapsed] = useState(0)
  const startRef = useRef<number | null>(null)
  const baseRef = useRef(0)
  const firedRef = useRef(false)
  const onTimeUpRef = useRef(onTimeUp)
  useLayoutEffect(() => {
    onTimeUpRef.current = onTimeUp
  })

  useEffect(() => {
    if (!running) {
      if (startRef.current != null) {
        baseRef.current += performance.now() - startRef.current
        startRef.current = null
        setElapsed(baseRef.current)
      }
      return
    }
    startRef.current = performance.now()
    const tick = () => {
      const now = baseRef.current + performance.now() - (startRef.current ?? performance.now())
      setElapsed(now)
      if (budgetMs != null && now >= budgetMs && !firedRef.current) {
        firedRef.current = true
        onTimeUpRef.current?.()
      }
    }
    const id = setInterval(tick, 200)
    return () => {
      clearInterval(id)
      if (startRef.current != null) {
        baseRef.current += performance.now() - startRef.current
        startRef.current = null
      }
    }
  }, [running, budgetMs])

  const remaining = budgetMs == null ? null : Math.max(0, budgetMs - elapsed)
  return { elapsed, remaining }
}
