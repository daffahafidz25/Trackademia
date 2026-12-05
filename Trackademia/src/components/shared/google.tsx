"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { api, errorText, googleConnectUrl } from "@/lib/api"
import { useBackend } from "./backend"
import { useToast } from "./toast"

export type GoogleService = { connected: boolean; url: string | null; lastSync: string | null }
export type GoogleStatus = { configured: boolean; email: string | null; drive: GoogleService; calendar: GoogleService }
export type DriveSyncResult = { uploaded: number; failed: number; folders: number; rootUrl: string }
export type CalendarSyncResult = { updated: number; unlinked: number; skipped: number; pushed: number; calendarUrl: string | null }

const OFF: GoogleService = { connected: false, url: null, lastSync: null }
const UNKNOWN: GoogleStatus = { configured: false, email: null, drive: OFF, calendar: OFF }

type Ctx = {
  /** null while loading or when the backend is offline */
  status: GoogleStatus | null
  refresh: () => Promise<void>
  /** full-page redirect to Google's consent screen, then back to `next` */
  connect: (service: "drive" | "calendar" | "all", next: string) => void
  disconnect: () => Promise<void>
  syncDrive: () => Promise<DriveSyncResult>
  syncCalendar: () => Promise<CalendarSyncResult>
}
const GoogleCtx = createContext<Ctx>({
  status: null,
  refresh: async () => {},
  connect: () => {},
  disconnect: async () => {},
  syncDrive: async () => ({ uploaded: 0, failed: 0, folders: 0, rootUrl: "" }),
  syncCalendar: async () => ({ updated: 0, unlinked: 0, skipped: 0, pushed: 0, calendarUrl: null }),
})
export const useGoogle = () => useContext(GoogleCtx)

const RETURN_MSG: Record<string, { title: string; desc: string; ok: boolean }> = {
  terhubung: { title: "Google terhubung", desc: "Folder Drive dan/atau kalender Trackademia sudah disiapkan.", ok: true },
  batal: { title: "Koneksi Google dibatalkan", desc: "Kamu bisa menghubungkan lagi kapan saja.", ok: false },
  gagal: { title: "Gagal menghubungkan Google", desc: "Izin ditolak atau sesi kedaluwarsa. Coba lagi.", ok: false },
}

/** Google Drive & Calendar connection status for the signed-in user (backend: /api/google/*). */
export function GoogleProvider({ children }: { children: ReactNode }) {
  const online = useBackend()
  const toast = useToast()
  const [status, setStatus] = useState<GoogleStatus | null>(null)

  const refresh = useCallback(async () => {
    try {
      setStatus(await api<GoogleStatus>("/api/google/status"))
    } catch {
      setStatus(UNKNOWN)
    }
  }, [])

  useEffect(() => {
    if (!online) return
    let cancelled = false
    api<GoogleStatus>("/api/google/status")
      .then((s) => !cancelled && setStatus(s))
      .catch(() => !cancelled && setStatus(UNKNOWN))
    return () => {
      cancelled = true
    }
  }, [online])

  // back from Google: ?google=terhubung|batal|gagal&layanan=… → toast, then clean the URL
  // (kept in a ref: dev StrictMode runs effects twice and the URL is already cleaned on the second run)
  const returned = useRef<string | null>(null)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const result = params.get("google")
    if (result) {
      returned.current = result
      params.delete("google")
      params.delete("layanan")
      const qs = params.toString()
      window.history.replaceState(null, "", window.location.pathname + (qs ? `?${qs}` : ""))
    }
    if (!returned.current) return
    const msg = RETURN_MSG[returned.current] ?? RETURN_MSG.gagal
    const t = setTimeout(() => {
      returned.current = null
      toast({ tone: msg.ok ? "success" : "info", title: msg.title, desc: msg.desc })
    }, 1800)
    return () => clearTimeout(t)
  }, [toast])

  useEffect(() => {
    if (!online || !status?.calendar.connected) return
    let stopped = false, busy = false
    const poll = async () => {
      if (busy || stopped || document.visibilityState !== "visible") return
      busy = true
      try {
        const result = await api<{updated:number; unlinked:number; taskUpdated:number}>("/api/google/calendar/pull", {method:"POST"})
        if (!stopped && (result.updated || result.unlinked || result.taskUpdated)) window.dispatchEvent(new Event("trackademia:calendar-changed"))
      } catch { /* retry at next interval; manual sync exposes errors */ }
      finally { busy = false }
    }
    void poll()
    const timer = setInterval(poll, 60000)
    document.addEventListener("visibilitychange", poll)
    return () => { stopped = true; clearInterval(timer); document.removeEventListener("visibilitychange", poll) }
  }, [online, status?.calendar.connected])

  const value = useMemo<Ctx>(
    () => ({
      status: online ? status : null,
      refresh,
      connect: (service, next) => {
        if (status && !status.configured) {
          toast({ tone: "info", title: "Google belum dikonfigurasi", desc: "Isi GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET di backend/.env (lihat README)." })
          return
        }
        window.location.assign(googleConnectUrl(service, next))
      },
      disconnect: async () => {
        try {
          await api("/api/google/disconnect", { method: "POST" })
          await refresh()
          toast({ tone: "info", title: "Google diputus", desc: "File di Drive dan kalender di Google tetap aman. Hubungkan lagi kapan saja." })
        } catch (e) {
          toast({ tone: "info", title: "Gagal memutus Google", desc: errorText(e) })
        }
      },
      syncDrive: async () => {
        const r = await api<DriveSyncResult>("/api/google/drive/sync", { method: "POST" })
        await refresh()
        return r
      },
      syncCalendar: async () => {
        const r = await api<CalendarSyncResult>("/api/google/calendar/sync", { method: "POST" })
        window.dispatchEvent(new Event("trackademia:calendar-changed"))
        await refresh()
        return r
      },
    }),
    [online, status, refresh, toast]
  )
  return <GoogleCtx.Provider value={value}>{children}</GoogleCtx.Provider>
}

/** "2 mnt lalu" style label for a last-sync ISO timestamp (call from effects/handlers or after mount). */
export function syncedAgo(iso: string | null, now: number) {
  if (!iso) return "belum pernah"
  const min = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000))
  if (min < 1) return "baru saja"
  if (min < 60) return `${min} mnt lalu`
  const h = Math.round(min / 60)
  return h < 24 ? `${h} jam lalu` : `${Math.round(h / 24)} hari lalu`
}
