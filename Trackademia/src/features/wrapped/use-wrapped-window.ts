"use client"

import { useCallback, useEffect, useState } from "react"
import { api, errorText } from "@/lib/api"

import type { SemesterTerm } from "./report"

export type WrappedWindow = {
  term: SemesterTerm
  available: boolean
  opensAt: string
  closesAt: string
  serverTime: string
  changesAt: string
}

export function openingDate(window: WrappedWindow) {
  return new Date(window.opensAt).toLocaleDateString("id-ID", {
    day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta",
  })
}

// Both endpoints use the server's WIB clock. Recheck at the boundary even if the tab stays open.
export function useWrappedWindow<T extends WrappedWindow>(path: string) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState("")
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => {
    setData(null)
    setError("")
    setAttempt(n => n + 1)
  }, [])

  useEffect(() => {
    const ctrl = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    const requestedAt = Date.now()
    let expires = Infinity
    function check() {
      clearTimeout(timer)
      if (!Number.isFinite(expires) || ctrl.signal.aborted) return
      const remaining = expires - Date.now()
      if (remaining <= 0) {
        expires = Infinity
        retry()
      } else {
        // Browser timers are capped at a signed 32-bit number of milliseconds.
        timer = setTimeout(check, Math.min(remaining, 2_000_000_000))
      }
    }
    api<T>(path, { signal: ctrl.signal, cache: "no-store" }).then(result => {
      if (ctrl.signal.aborted) return
      const lifetime = Date.parse(result.changesAt) - Date.parse(result.serverTime)
      if (typeof result.available !== "boolean" || !Number.isFinite(Date.parse(result.opensAt)) || !(lifetime > 0)) {
        throw new Error("Jadwal Wrapped belum tersedia dari server.")
      }
      expires = requestedAt + lifetime
      if (expires > Date.now()) setData(result)
      check()
    }).catch(e => { if (!ctrl.signal.aborted) setError(errorText(e)) })
    document.addEventListener("visibilitychange", check)
    window.addEventListener("pageshow", check)
    return () => {
      ctrl.abort()
      clearTimeout(timer)
      document.removeEventListener("visibilitychange", check)
      window.removeEventListener("pageshow", check)
    }
  }, [path, attempt, retry])
  return { data, error, retry }
}
