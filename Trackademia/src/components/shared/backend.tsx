"use client"

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import { API_URL, api, errorText, setUploadLimitMb } from "@/lib/api"
import { useToast } from "./toast"

/** null = still checking, true = backend reachable, false = offline (demo data, changes not saved). */
type Status = boolean | null
const BackendCtx = createContext<Status>(null)
export const useBackend = () => useContext(BackendCtx)

export function BackendProvider({ children }: { children: ReactNode }) {
  const [online, setOnline] = useState<Status>(null)
  const toast = useToast()

  useEffect(() => {
    let cancelled = false
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 3500)
    fetch(`${API_URL}/api/health`, { signal: ctrl.signal })
      .then(async (r) => {
        if (cancelled) return
        if (r.ok) {
          const info = (await r.json().catch(() => ({}))) as { maxUploadMb?: number }
          if (info.maxUploadMb) setUploadLimitMb(info.maxUploadMb)
        }
        setOnline(r.ok)
      })
      .catch(() => !cancelled && setOnline(false))
      .finally(() => clearTimeout(timer))
    return () => {
      cancelled = true
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [])

  useEffect(() => {
    if (online !== false) return
    const t = setTimeout(() => toast({ tone: "info", title: "Mode demo (offline)", desc: "Server Trackademia tidak terhubung — memakai data contoh, perubahan tidak disimpan." }), 2200)
    return () => clearTimeout(t)
  }, [online, toast])

  return <BackendCtx.Provider value={online}>{children}</BackendCtx.Provider>
}

/**
 * A list mirrored from the API: starts with `initial` (demo data, used as-is when offline), loads `path` once the
 * backend is reachable, and applies optimistic changes that roll back (with a toast) if the request fails.
 */
export function useRemoteList<Row, T>(path: string, initial: T[] | (() => T[]), fromApi: (row: Row) => T, opts: { waitForServer?: boolean } = {}) {
  const online = useBackend()
  const toast = useToast()
  // waitForServer: start empty (no flash of demo data) and only fall back to `initial` when offline
  // a function initial (demo data that reads the clock) is only resolved in the offline effect, never during render
  const [list, setList] = useState<T[]>(opts.waitForServer || typeof initial === "function" ? [] : initial)
  const initialRef = useRef(initial)
  const [loaded, setLoaded] = useState(false)
  const listRef = useRef(list)
  const mapRef = useRef(fromApi)
  useEffect(() => {
    listRef.current = list
    mapRef.current = fromApi
  })

  useEffect(() => {
    if (online === null) return
    let cancelled = false
    if (!online) {
      Promise.resolve().then(() => {
        if (cancelled) return
        const init = initialRef.current
        setList(typeof init === "function" ? init() : init)
        setLoaded(true)
      })
    } else {
      api<Row[]>(path)
        .then((rows) => !cancelled && setList(rows.map((r) => mapRef.current(r))))
        .catch((e) => !cancelled && toast({ tone: "info", title: "Gagal memuat data", desc: errorText(e) }))
        .finally(() => !cancelled && setLoaded(true))
    }
    return () => {
      cancelled = true
    }
  }, [online, path, toast])

  /** Apply `change` now; if online run `request` and reconcile with `onOk`, else keep the local change. */
  const mutate = useCallback(
    <R,>(change: (l: T[]) => T[], request?: () => Promise<R>, onOk?: (res: R) => void) => {
      const prev = listRef.current
      setList(change)
      if (!online || !request) return
      request()
        .then((res) => onOk?.(res))
        .catch((e) => {
          setList(prev)
          toast({ tone: "info", title: "Perubahan tidak tersimpan", desc: errorText(e) })
        })
    },
    [online, toast]
  )

  /** Re-fetch from the server (e.g. after a Google sync changed rows on the backend). */
  const reload = useCallback(async () => {
    if (!online) return
    const rows = await api<Row[]>(path)
    setList(rows.map((r) => mapRef.current(r)))
  }, [online, path])

  useEffect(() => {
    if (!online || !["/api/tasks", "/api/sessions"].includes(path)) return
    const changed = () => { void reload().catch(() => {}) }
    window.addEventListener("trackademia:calendar-changed", changed)
    return () => window.removeEventListener("trackademia:calendar-changed", changed)
  }, [online, path, reload])
  return { list, setList, loaded, online, mutate, reload }
}
