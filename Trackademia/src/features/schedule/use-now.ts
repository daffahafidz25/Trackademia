"use client"

import { useEffect, useState } from "react"

/**
 * Current time, refreshed every `intervalMs`. Returns `null` during prerender / first paint
 * (cacheComponents forbids reading the clock while rendering), so callers render a neutral state first.
 */
export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    const tick = () => setNow(new Date())
    const first = setTimeout(tick, 0)
    const id = setInterval(tick, intervalMs)
    return () => {
      clearTimeout(first)
      clearInterval(id)
    }
  }, [intervalMs])
  return now
}
