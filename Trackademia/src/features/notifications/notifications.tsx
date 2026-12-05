"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { AlarmClock, CheckCircle2, CircleAlert, ClipboardList, Paperclip, Timer, type LucideIcon } from "lucide-react"
import { useRemoteList } from "@/components/shared/backend"
import { useToast } from "@/components/shared/toast"
import { api } from "@/lib/api"
import { playNotifSound, primeAudio } from "@/lib/sound"
import { demoNotifs, type Notif, type NotifKind } from "@/features/tasks/data"
import { useReminders } from "@/features/tasks/use-tasks"

const SOUND_KEY = "trackademia-notif-sound"
const PREFS_KEY = "trackademia-notif-prefs"

/** volume 0–1 and "jam tenang" (no sound between two times, e.g. 22:00–06:00; may wrap past midnight) */
export type NotifPrefs = { volume: number; quiet: boolean; quietFrom: string; quietTo: string }
const DEFAULT_PREFS: NotifPrefs = { volume: 0.8, quiet: false, quietFrom: "22:00", quietTo: "06:00" }
const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number)
  return (h || 0) * 60 + (m || 0)
}
export function inQuietHours(p: NotifPrefs, at = new Date()) {
  if (!p.quiet) return false
  const now = at.getHours() * 60 + at.getMinutes()
  const a = toMin(p.quietFrom)
  const b = toMin(p.quietTo)
  return a === b ? false : a < b ? now >= a && now < b : now >= a || now < b
}
const POLL_MS = 60_000
/** fired on window when new notifications arrive (the bell listens to wiggle) */
export const NOTIF_EVENT = "trackademia:notif-new"

export const NOTIF_ICON: Record<NotifKind, [LucideIcon, string]> = {
  reminder: [AlarmClock, "amber"],
  late: [CircleAlert, "rose"],
  done: [CheckCircle2, "emerald"],
  added: [ClipboardList, "cobalt"],
  attach: [Paperclip, "sky"],
  timer: [Timer, "violet"],
}
export const notifHref = (n: Notif) => (n.kind === "timer" ? "/focus" : "/tugas")

export function timeAgo(iso: string, now: number) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (s < 60) return "baru saja"
  if (s < 3600) return `${Math.floor(s / 60)} mnt lalu`
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`
  const d = Math.floor(s / 86400)
  return d === 1 ? "kemarin" : `${d} hari lalu`
}

type Ctx = {
  notifs: Notif[]
  unread: number
  loaded: boolean
  sound: boolean
  setSound: (v: boolean) => void
  prefs: NotifPrefs
  setPrefs: (p: Partial<NotifPrefs>) => void
  /** play the notification sound once at the current volume */
  testSound: (urgent?: boolean) => void
  readOne: (n: Notif) => void
  readAll: () => void
  remove: (n: Notif) => void
  /** re-fetch now (after an action that creates notifications on the server) */
  reload: () => void
}
const NotifCtx = createContext<Ctx | null>(null)
export function useNotifs() {
  const c = useContext(NotifCtx)
  if (!c) throw new Error("useNotifs di luar NotificationsProvider")
  return c
}

/**
 * One notification feed for the whole signed-in app (topbar bell + Dashboard panel). Polls the API — which also
 * generates due reminders — and plays a sound / shows a browser notification for every newly arrived item.
 */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { list, loaded, online, mutate, reload: fetchNow } = useRemoteList<Notif, Notif>("/api/notifications", demoNotifs, (n) => n, { waitForServer: true })
  const { cfg } = useReminders()
  const toast = useToast()
  const [sound, setSoundState] = useState(true)
  const [prefs, setPrefsState] = useState<NotifPrefs>(DEFAULT_PREFS)
  const seen = useRef<Set<number> | null>(null)
  const soundRef = useRef(sound)
  const prefsRef = useRef(prefs)
  const cfgRef = useRef(cfg)
  useEffect(() => {
    soundRef.current = sound
    prefsRef.current = prefs
    cfgRef.current = cfg
  })

  useEffect(() => {
    primeAudio()
    const t = setTimeout(() => {
      try {
        setSoundState(localStorage.getItem(SOUND_KEY) !== "off")
        setPrefsState({ ...DEFAULT_PREFS, ...(JSON.parse(localStorage.getItem(PREFS_KEY) ?? "null") as Partial<NotifPrefs> | null) })
      } catch {}
    }, 0)
    return () => clearTimeout(t)
  }, [])

  const setSound = useCallback((v: boolean) => {
    setSoundState(v)
    try {
      localStorage.setItem(SOUND_KEY, v ? "on" : "off")
    } catch {}
    if (v) playNotifSound(false, prefsRef.current.volume)
  }, [])

  const setPrefs = useCallback((p: Partial<NotifPrefs>) => {
    setPrefsState((cur) => {
      const next = { ...cur, ...p }
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next))
      } catch {}
      return next
    })
  }, [])

  const reload = useCallback(() => {
    void fetchNow().catch(() => {})
  }, [fetchNow])

  // poll (reminders are generated server-side on GET) + refresh when the tab comes back
  useEffect(() => {
    if (!online) return
    const id = setInterval(reload, POLL_MS)
    const onVis = () => document.visibilityState === "visible" && reload()
    document.addEventListener("visibilitychange", onVis)
    return () => {
      clearInterval(id)
      document.removeEventListener("visibilitychange", onVis)
    }
  }, [online, reload])

  // announce new arrivals: the first load only records what is already there
  useEffect(() => {
    if (!loaded) return
    if (seen.current === null) {
      seen.current = new Set(list.map((n) => n.id))
      return
    }
    const fresh = list.filter((n) => !seen.current!.has(n.id))
    if (!fresh.length) return
    fresh.forEach((n) => seen.current!.add(n.id))
    window.dispatchEvent(new CustomEvent(NOTIF_EVENT, { detail: fresh.length }))
    // the timer already rings its own alarm
    const audible = fresh.filter((n) => n.kind !== "timer")
    if (soundRef.current && audible.length && !inQuietHours(prefsRef.current))
      playNotifSound(
        audible.some((n) => n.kind === "late"),
        prefsRef.current.volume
      )
    // reminders come from the server while the user may be elsewhere — surface them
    const remote = fresh.filter((n) => n.kind === "reminder" || n.kind === "late")
    if (remote.length) {
      if (document.visibilityState === "visible") toast({ tone: "info", title: remote.length > 1 ? `${remote.length} pengingat baru` : "Pengingat tugas", desc: remote[0].message })
      else if (cfgRef.current.browser)
        try {
          if (Notification.permission === "granted") remote.slice(0, 3).forEach((n) => new Notification("Trackademia", { body: n.message, icon: "/icon.svg", tag: `notif-${n.id}` }))
        } catch {}
    }
  }, [list, loaded, toast])

  const value = useMemo<Ctx>(
    () => ({
      notifs: list,
      unread: list.filter((n) => !n.read).length,
      loaded,
      sound,
      setSound,
      prefs,
      setPrefs,
      testSound: (urgent = false) => playNotifSound(urgent, prefs.volume),
      readOne: (n) => {
        if (n.read) return
        mutate(
          (l) => l.map((x) => (x.id === n.id ? { ...x, read: true } : x)),
          () => api(`/api/notifications/${n.id}/read`, { method: "POST" })
        )
      },
      readAll: () =>
        mutate(
          (l) => l.map((n) => ({ ...n, read: true })),
          () => api("/api/notifications/read-all", { method: "POST" })
        ),
      remove: (n) =>
        mutate(
          (l) => l.filter((x) => x.id !== n.id),
          () => api(`/api/notifications/${n.id}`, { method: "DELETE" })
        ),
      reload,
    }),
    [list, loaded, mutate, prefs, reload, setPrefs, setSound, sound]
  )

  return <NotifCtx.Provider value={value}>{children}</NotifCtx.Provider>
}
