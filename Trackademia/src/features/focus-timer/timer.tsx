"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, motion } from "motion/react"
import { Coffee, PartyPopper, Timer as TimerIcon, X } from "lucide-react"
import { useBackend } from "@/components/shared/backend"
import { useUser } from "@/components/shared/user"
import { useToast } from "@/components/shared/toast"
import { useFocusTrap } from "@/hooks/use-focus-trap"
import { api } from "@/lib/api"
import { NOTIFY_HELP, ensureNotifyPermission, notifyPermission, showSystemNotification } from "@/lib/system-notify"
import { cn } from "@/lib/utils"
import { pauseAmbient, playAmbient, setAmbientVolume } from "./ambient"
import { useNotifs } from "@/features/notifications/notifications"

export type Mode = "pomo" | "long" | "custom"
export type Phase = "focus" | "break"
export type TimerCfg = {
  focus: number
  break: number
  long: number
  custom: number
}
export type FocusLog = { id?: string; at: number; min: number; task: string | null; taskId?: string | null; course?: string | null }
type Linked = { id: string; title: string; course?: string } | null

const CFG_KEY = "trackademia-focus-cfg"
const STATE_KEY = "trackademia-focus-state"
const LOG_KEY = "trackademia-focus-log"
const PIP_KEY = "trackademia-focus-pip"
const AMBIENT_KEY = "trackademia-focus-ambient"
export const DEFAULT_CFG: TimerCfg = {
  focus: 25,
  break: 5,
  long: 15,
  custom: 45,
}
const clampMin = (v: number) => Math.max(1, Math.min(180, Math.round(v) || 1))

export const minutesOf = (mode: Mode, phase: Phase, cfg: TimerCfg) => (mode === "pomo" ? (phase === "focus" ? cfg.focus : cfg.break) : mode === "long" ? cfg.long : cfg.custom)
export const labelOf = (mode: Mode, phase: Phase) => (mode === "pomo" ? (phase === "focus" ? "Fokus" : "Istirahat") : mode === "long" ? "Istirahat panjang" : "Fokus kustom")
export const isFocusPhase = (mode: Mode, phase: Phase) => mode === "custom" || (mode === "pomo" && phase === "focus")

export type Done = { mode: Mode; phase: Phase; min: number; next: { mode: Mode; phase: Phase } }

/** "are you sure?" before a running session is cut short (switching to a break, skipping, changing mode) */
export type Confirm = { title: string; desc: string; ok: string; cancel: string; toBreak: boolean; run: () => void }

/** friendly OS-notification copy when a session ends (shown even while the user is in another app) */
function systemCopy(d: Done, cfg: TimerCfg, task: string | null) {
  if (d.mode === "pomo" && d.phase === "focus") {
    const long = d.next.mode === "long"
    return {
      title: long ? "Waktunya istirahat panjang 🛋️" : "Waktunya istirahat ☕",
      body: `Mantap, ${d.min} menit fokus${task ? ` buat “${task}”` : ""} beres! Rehat ${long ? cfg.long : cfg.break} menit dulu, ya.`,
    }
  }
  if (d.next.mode === "pomo" && d.next.phase === "focus") return { title: "Istirahat selesai 💪", body: `Udah seger lagi? Yuk lanjut fokus ${cfg.focus} menit.` }
  if (d.mode === "custom") return { title: "Waktu habis ⏰", body: `${d.min} menit fokus${task ? ` buat “${task}”` : ""} beres. Keren!` }
  return { title: "Istirahat selesai 💪", body: "Siap lanjut lagi? Buka Trackademia buat mulai sesi berikutnya." }
}

/** Pengaturan → Focus Timer: Pomodoro cycle length (0 = never switch to a long break), auto-start, alarm volume */
export type TimerPrefs = { cycles: number; autoStart: boolean; alarmVolume: number }
export const DEFAULT_PREFS: TimerPrefs = { cycles: 4, autoStart: false, alarmVolume: 0.7 }
const PREFS_KEY = "trackademia-focus-prefs"

/** Shared copy for the "session finished" modal and the PiP window */
export function doneCopy(d: Done, cfg: TimerCfg) {
  const toLong = d.next.mode === "long" && d.mode === "pomo"
  if (d.mode === "pomo" && d.phase === "focus")
    return {
      emoji: "🎉",
      title: "Sesi fokus selesai!",
      desc: toLong ? `Kerja bagus! Waktunya istirahat panjang ${cfg.long} menit.` : `Kerja bagus! Ambil napas dulu — istirahat ${cfg.break} menit.`,
      cta: toLong ? "Mulai istirahat panjang" : "Mulai istirahat",
    }
  if (d.next.mode === "pomo" && d.next.phase === "focus")
    return { emoji: "⏰", title: d.mode === "long" ? "Istirahat panjang selesai!" : "Istirahat selesai!", desc: `Siap kembali fokus ${cfg.focus} menit?`, cta: "Fokus lagi" }
  return { emoji: "✅", title: "Waktu habis!", desc: `Sesi ${labelOf(d.mode, d.phase).toLowerCase()} ${d.min} menit selesai.`, cta: "Ulangi" }
}

/** Document Picture-in-Picture (Chrome/Edge 116+): an always-on-top window that stays visible over other tabs/apps. */
type DocPip = { requestWindow: (o: { width: number; height: number }) => Promise<Window>; window: Window | null }
const docPip = (): DocPip | null =>
  typeof window !== "undefined" && "documentPictureInPicture" in window ? (window as unknown as { documentPictureInPicture: DocPip }).documentPictureInPicture : null

/** copy every stylesheet + the theme/font classes into the PiP document so Tailwind classes render there too */
function mirrorStyles(w: Window) {
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const css = Array.from(sheet.cssRules)
        .map((r) => r.cssText)
        .join("\n")
      const el = w.document.createElement("style")
      el.textContent = css
      w.document.head.appendChild(el)
    } catch {
      if (sheet.href) {
        const link = w.document.createElement("link")
        link.rel = "stylesheet"
        link.href = sheet.href
        w.document.head.appendChild(link)
      }
    }
  }
  const sync = () => {
    w.document.documentElement.className = document.documentElement.className
    w.document.documentElement.style.colorScheme = document.documentElement.style.colorScheme
    w.document.body.className = document.body.className
  }
  sync()
  const mo = new MutationObserver(sync)
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style"] })
  w.addEventListener("pagehide", () => mo.disconnect())
}

type Ctx = {
  mode: Mode
  phase: Phase
  cfg: TimerCfg
  total: number
  left: number
  running: boolean
  /** started and not reset — shows the mini-player */
  active: boolean
  /** running end timestamp (ms) — lets other windows compute the clock themselves */
  endAt: number | null
  done: Done | null
  closeDone: (next: boolean) => void
  /** pending "yakin mau ganti sesi?" question, answered with answerConfirm */
  confirm: Confirm | null
  answerConfirm: (ok: boolean) => void
  /** Pomodoro only: jump to the focus / break phase (asks first while a session is running) */
  selectPhase: (p: Phase) => void
  /** floating panel (other pages) */
  panel: boolean
  openPanel: () => void
  closePanel: () => void
  /** user closed the floating widget; it stays hidden until the timer is started/opened again */
  hidden: boolean
  dismiss: () => void
  /** Picture-in-Picture window, when open */
  pip: Window | null
  pipSupported: boolean
  openPip: () => Promise<void>
  closePip: () => void
  /** open the PiP window automatically when the user switches to another tab (closed again on return) */
  autoPip: boolean
  setAutoPip: (v: boolean) => void
  /** brown-noise background while a session runs (0 = off) — also what lets Chrome auto-open the PiP window */
  ambient: number
  setAmbient: (v: number) => void
  prefs: TimerPrefs
  setPrefs: (p: Partial<TimerPrefs>) => void
  /** play the end-of-session chime once at the current volume */
  testAlarm: () => void
  /** delete every recorded focus session (server + this browser) */
  clearLog: () => Promise<void>
  linked: Linked
  log: FocusLog[]
  start: () => void
  pause: () => void
  toggle: () => void
  reset: () => void
  skip: () => void
  setMode: (m: Mode) => void
  setCfg: (c: Partial<TimerCfg>) => void
  link: (t: Linked) => void
}
const TimerCtx = createContext<Ctx | null>(null)
export function useFocusTimer() {
  const c = useContext(TimerCtx)
  if (!c) throw new Error("useFocusTimer di luar FocusTimerProvider")
  return c
}

const read = <T,>(k: string): T | null => {
  try {
    const s = localStorage.getItem(k)
    return s ? (JSON.parse(s) as T) : null
  } catch {
    return null
  }
}
const write = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v))
  } catch {}
}

/** OS notification that stays until clicked; clicking brings Trackademia back to the front */
function notifySystem(title: string, body: string) {
  showSystemNotification(title, body, { sticky: true, tag: "trackademia-timer" })
}

/* ───────────── alarm (WebAudio, no asset) ───────────── */
function useAlarm(volume: React.RefObject<number>) {
  const ctx = useRef<AudioContext | null>(null)
  const loop = useRef<ReturnType<typeof setInterval> | null>(null)
  const stop = useCallback(() => {
    if (loop.current) clearInterval(loop.current)
    loop.current = null
  }, [])
  const start = useCallback(
    (repeat = true) => {
      stop()
      if (volume.current <= 0) return
      try {
        ctx.current ??= new AudioContext()
        const ac = ctx.current
        void ac.resume().catch(() => {})
        const chime = () => {
          ;[0, 0.18, 0.36].forEach((d, i) => {
            const o = ac.createOscillator()
            const g = ac.createGain()
            o.type = "sine"
            o.frequency.value = [880, 1175, 1568][i]
            const t = ac.currentTime + d
            g.gain.setValueAtTime(0.0001, t)
            g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.3 * volume.current), t + 0.02)
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45)
            o.connect(g).connect(ac.destination)
            o.start(t)
            o.stop(t + 0.5)
          })
        }
        chime()
        if (!repeat) return
        let n = 0
        loop.current = setInterval(() => (++n >= 6 ? stop() : chime()), 1800)
      } catch {}
    },
    [stop, volume]
  )
  useEffect(() => stop, [stop])
  return { start, stop }
}

/* ───────────── provider (mounted once in AppShell) ───────────── */
export function FocusTimerProvider({ children }: { children: ReactNode }) {
  const online = useBackend()
  const { user, loaded } = useUser()
  const storageScope = loaded && online !== null ? (online ? user.username : "offline-demo") : null
  const stateKey = `${STATE_KEY}:${storageScope}`
  const logKey = `${LOG_KEY}:${storageScope}`
  const pendingKey = `${LOG_KEY}:pending:${storageScope}`
  const { reload: reloadNotifs } = useNotifs()
  const [cfg, setCfgState] = useState<TimerCfg>(DEFAULT_CFG)
  const [mode, setModeState] = useState<Mode>("pomo")
  const [phase, setPhase] = useState<Phase>("focus")
  const [total, setTotal] = useState(DEFAULT_CFG.focus * 60)
  const [left, setLeft] = useState(DEFAULT_CFG.focus * 60)
  const [endAt, setEndAt] = useState<number | null>(null)
  const [linked, setLinked] = useState<Linked>(null)
  const [log, setLog] = useState<FocusLog[]>([])
  const sessionKey = useRef<string | null>(null)
  const finished = useRef<number | null>(null)
  const [done, setDone] = useState<Done | null>(null)
  const [panel, setPanel] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [pip, setPip] = useState<Window | null>(null)
  const [pipSupported, setPipSupported] = useState(false)
  const [autoPip, setAutoPipState] = useState(true)
  const [ambient, setAmbientState] = useState(0)
  const [prefs, setPrefsState] = useState<TimerPrefs>(DEFAULT_PREFS)
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const warnedBlocked = useRef(false)
  const alarmVolume = useRef(DEFAULT_PREFS.alarmVolume)
  const pomoCount = useRef(0)
  /** the current long break was started by the Pomodoro cycle → return to Pomodoro afterwards */
  const longFromCycle = useRef(false)
  const toast = useToast()
  const alarm = useAlarm(alarmVolume)
  useEffect(() => {
    alarmVolume.current = prefs.alarmVolume
  }, [prefs.alarmVolume])
  const [hydratedScope, setHydratedScope] = useState<string | null>(null)
  const hydrated = !!storageScope && hydratedScope === storageScope
  const running = endAt !== null
  const active = running || (left > 0 && left < total)

  // hydrate from localStorage (after mount — never during render)
  useEffect(() => {
    if (!storageScope) return
    const t = setTimeout(() => {
      const c = read<Partial<TimerCfg>>(CFG_KEY)
      const merged = { ...DEFAULT_CFG, ...c }
      setPipSupported(!!docPip())
      setAutoPipState(read<boolean>(PIP_KEY) ?? true)
      setAmbientState(read<number>(AMBIENT_KEY) ?? 0)
      setPrefsState({ ...DEFAULT_PREFS, ...read<Partial<TimerPrefs>>(PREFS_KEY) })
      setCfgState(merged)

      const s = read<{
        mode: Mode
        phase: Phase
        total: number
        left: number
        endAt: number | null
        linked: Linked
        sessionKey?: string
      }>(stateKey)
      if (s) {
        setModeState(s.mode)
        setPhase(s.phase)
        setTotal(s.total)
        setLinked(s.linked)
        sessionKey.current = s.sessionKey ?? null
        if (s.endAt) {
          setEndAt(s.endAt)
          setLeft(Math.max(0, Math.ceil((s.endAt - Date.now()) / 1000)))
        } else setLeft(s.endAt ? s.total : s.left)
      } else {
        sessionKey.current = null
        setLinked(null)
        setEndAt(null)
        setModeState("pomo")
        setPhase("focus")
        setTotal(merged.focus * 60)
        setLeft(merged.focus * 60)
      }
      setHydratedScope(storageScope)
    }, 0)
    return () => clearTimeout(t)
  }, [storageScope, stateKey])

  // persist only after hydrating, or the defaults of the first render would overwrite the saved session
  useEffect(() => {
    if (hydrated && storageScope) write(stateKey, { mode, phase, total, left, endAt, linked, sessionKey: sessionKey.current })
  }, [hydrated, storageScope, stateKey, mode, phase, total, left, endAt, linked])

  const flushing = useRef(false)
  const flushPending = useCallback(async () => {
    if (!online || !storageScope || flushing.current) return
    flushing.current = true
    try {
      for (const row of read<FocusLog[]>(pendingKey) ?? []) {
        try {
          const saved = await api<FocusLog>("/api/focus/sessions", {
            method: "POST",
            json: { sessionKey: row.id, taskId: row.taskId, endedAt: new Date(row.at).toISOString(), durationSeconds: Math.round(row.min * 60) },
          })
          write(
            pendingKey,
            (read<FocusLog[]>(pendingKey) ?? []).filter((x) => x.id !== row.id)
          )
          setLog((l) => [...l.filter((x) => x.id !== saved.id), saved].sort((a, b) => a.at - b.at))
        } catch {
          toast({ tone: "info", title: "Sesi fokus belum tersinkron", desc: "Sesi tersimpan sementara di browser. Akan dicoba lagi." })
          break
        }
      }
    } finally {
      flushing.current = false
    }
  }, [online, storageScope, pendingKey, toast])

  useEffect(() => {
    if (!storageScope) return
    let cancelled = false
    if (!online) {
      Promise.resolve().then(() => {
        if (!cancelled) setLog(read<FocusLog[]>(logKey) ?? [])
      })
      return () => {
        cancelled = true
      }
    }
    const reload = () =>
      api<FocusLog[]>("/api/focus/sessions")
        .then((rows) => {
          if (!cancelled) setLog(rows)
        })
        .catch(() => {})
    void flushPending().then(reload)
    const timer = setInterval(() => {
      void flushPending().then(reload)
    }, 60000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [online, storageScope, logKey, flushPending])

  /** finish screen → next session (or the same one again, not running) */
  const startNext = useCallback(
    (d: Done, run: boolean) => {
      const n = run ? d.next : { mode: d.mode, phase: d.phase }
      if (run) {
        if (n.mode === "long" && d.mode === "pomo") longFromCycle.current = true
        if (d.mode === "long" && n.mode === "pomo") longFromCycle.current = false
      }
      setModeState(n.mode)
      setPhase(n.phase)
      const s = minutesOf(n.mode, n.phase, cfg) * 60
      setTotal(s)
      setLeft(s)
      sessionKey.current = run ? crypto.randomUUID() : null
      setEndAt(run ? Date.now() + s * 1000 : null)
    },
    [cfg]
  )

  /** record a completed (or cut-short) focus session: server when online, this browser otherwise */
  const logFocus = useCallback(
    (at: number, min: number) => {
      const row = { id: sessionKey.current ?? crypto.randomUUID(), at, min, task: linked?.title ?? null, taskId: linked?.id ?? null, course: linked?.course ?? null }
      if (online) {
        write(pendingKey, [...(read<FocusLog[]>(pendingKey) ?? []).filter((x) => x.id !== row.id), row])
        void flushPending()
      } else {
        setLog((l) => {
          const next = [...l.filter((x) => x.id !== row.id), row].slice(-200)
          write(logKey, next)
          return next
        })
      }
      sessionKey.current = null
    },
    [flushPending, linked, logKey, online, pendingKey]
  )

  const finish = useCallback(() => {
    if (endAt === null || finished.current === endAt || !hydrated || !storageScope) return
    finished.current = endAt
    const min = Math.round(total / 60)
    setEndAt(null)
    setLeft(0)
    if (mode === "pomo" && phase === "focus") pomoCount.current += 1
    const next: Done["next"] =
      mode === "pomo" && phase === "focus"
        ? prefs.cycles > 0 && pomoCount.current % prefs.cycles === 0
          ? { mode: "long", phase: "focus" }
          : { mode: "pomo", phase: "break" }
        : mode === "pomo" || (mode === "long" && longFromCycle.current)
          ? { mode: "pomo", phase: "focus" }
          : { mode, phase }
    const d: Done = { mode, phase, min, next }
    if (prefs.autoStart) {
      alarm.start(false)
      // let the clock settle at 00:00 for a beat, then roll straight into the next session
      setTimeout(() => startNext(d, true), 1200)
      toast({ tone: "info", title: doneCopy(d, cfg).title, desc: `${labelOf(next.mode, next.phase)} dimulai otomatis.` })
    } else {
      setDone(d)
      alarm.start()
    }
    const msg = `Sesi ${labelOf(mode, phase).toLowerCase()} ${min} menit selesai${linked && isFocusPhase(mode, phase) ? ` — ${linked.title}` : ""}.`
    if (isFocusPhase(mode, phase)) logFocus(endAt, min)
    const sys = systemCopy(d, cfg, linked?.title ?? null)
    notifySystem(sys.title, prefs.autoStart ? `${sys.body} Sesi berikutnya jalan otomatis.` : sys.body)
    if (online)
      void api("/api/notifications", {
        method: "POST",
        json: { kind: "timer", message: msg },
      })
        .then(reloadNotifs)
        .catch(() => {})
  }, [alarm, cfg, endAt, linked, logFocus, mode, online, phase, prefs.autoStart, prefs.cycles, reloadNotifs, startNext, hydrated, storageScope, toast, total])

  // tick against an end timestamp, so background-tab throttling can't drift the clock
  useEffect(() => {
    if (endAt === null) return
    const tick = () => {
      const s = Math.ceil((endAt - Date.now()) / 1000)
      if (s <= 0) finish()
      else setLeft(s)
    }
    tick()
    // while a PiP window is open, drive the clock from it: it stays visible, so it isn't throttled like a hidden tab
    const host: Window = pip && !pip.closed ? pip : window
    const id = host.setInterval(tick, 250)
    // a worker's timer keeps firing in a hidden tab (Chrome slows page timers there to once a minute),
    // so the "waktunya istirahat" notification arrives on time even while the user is in another app
    let worker: Worker | null = null
    let url: string | null = null
    try {
      url = URL.createObjectURL(new Blob(["setInterval(function(){postMessage(0)},1000)"], { type: "text/javascript" }))
      worker = new Worker(url)
      worker.onmessage = tick
    } catch {}
    return () => {
      host.clearInterval(id)
      worker?.terminate()
      if (url) URL.revokeObjectURL(url)
    }
  }, [endAt, finish, pip])

  // remaining time in the tab title
  const baseTitle = useRef<string | null>(null)
  useEffect(() => {
    if (!active) {
      if (baseTitle.current !== null) document.title = baseTitle.current
      baseTitle.current = null
      return
    }
    if (baseTitle.current === null) baseTitle.current = document.title
    const mm = String(Math.floor(left / 60)).padStart(2, "0")
    const ss = String(left % 60).padStart(2, "0")
    document.title = `${running ? "▶" : "❚❚"} ${mm}:${ss} · ${labelOf(mode, phase)} — Trackademia`
  }, [active, left, mode, phase, running])

  const load = useCallback((m: Mode, p: Phase, c: TimerCfg) => {
    sessionKey.current = null
    const s = minutesOf(m, p, c) * 60
    setEndAt(null)
    setTotal(s)
    setLeft(s)
  }, [])

  const openPip = useCallback(async () => {
    const api = docPip()
    if (!api) {
      toast({ tone: "info", title: "Pop-up di luar tab belum didukung", desc: "Gunakan Chrome atau Edge terbaru. Notifikasi browser tetap muncul saat sesi selesai." })
      return
    }
    if (api.window) {
      api.window.focus()
      return
    }
    try {
      const w = await api.requestWindow({ width: 320, height: 380 })
      w.document.title = "Focus Timer — Trackademia"
      mirrorStyles(w)
      w.addEventListener("pagehide", () => setPip(null))
      setPip(w)
    } catch {
      toast({ tone: "info", title: "Pop-up timer tidak bisa dibuka", desc: "Klik tombol pop-up sekali lagi." })
    }
  }, [toast])
  const closePip = useCallback(() => {
    docPip()?.window?.close()
    setPip(null)
  }, [])

  /* ── pop-up only while the user is on another tab ──
     Chrome opens a PiP window without a click only from the Media Session "enterpictureinpicture" action, which it
     fires on tab switch when the page is playing audible media → the optional focus noise below. */
  const ambientOn = running && ambient > 0
  useEffect(() => {
    if (!ambientOn) {
      pauseAmbient()
      return
    }
    // right after the Start click, so autoplay is allowed; otherwise retry on the next interaction
    let retry: (() => void) | null = null
    void playAmbient(ambient).then((ok) => {
      if (ok) return
      retry = () => void playAmbient(ambient)
      window.addEventListener("pointerdown", retry, { once: true })
    })
    return () => {
      if (retry) window.removeEventListener("pointerdown", retry)
    }
    // volume changes are applied directly by setAmbient
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ambientOn])

  useEffect(() => {
    const ms = typeof navigator !== "undefined" ? navigator.mediaSession : undefined
    if (!ms || !pipSupported) return
    const action = "enterpictureinpicture" as MediaSessionAction
    if (!running || !autoPip) return
    try {
      ms.metadata = new MediaMetadata({ title: "Focus Timer", artist: "Trackademia" })
      ms.setActionHandler(action, () => void openPip())
    } catch {}
    return () => {
      try {
        ms.setActionHandler(action, null)
      } catch {}
    }
  }, [autoPip, openPip, pipSupported, running])

  // back on the Trackademia tab → the pop-up isn't needed here
  useEffect(() => {
    if (!pip) return
    const onVis = () => document.visibilityState === "visible" && closePip()
    document.addEventListener("visibilitychange", onVis)
    return () => document.removeEventListener("visibilitychange", onVis)
  }, [closePip, pip])

  const closeDone = useCallback(
    (next: boolean) => {
      alarm.stop()
      const d = done
      setDone(null)
      if (d) startNext(d, next)
    },
    [alarm, done, startNext]
  )

  const value = useMemo<Ctx>(() => {
    const start = () => {
      if (running || !hydrated || !storageScope) return
      sessionKey.current ??= crypto.randomUUID()
      const l = left > 0 ? left : total
      setLeft(l)
      setEndAt(Date.now() + l * 1000)
      setHidden(false)
      // a click → the browser lets us ask, so the end-of-session notice can reach the user in other apps
      const perm = notifyPermission()
      if (perm === "default") void ensureNotifyPermission()
      else if (perm === "denied" && !warnedBlocked.current) {
        warnedBlocked.current = true
        toast({ tone: "info", title: "Notifikasi timer diblokir", desc: NOTIFY_HELP.denied })
      }
    }
    const remaining = left // kept current by the tick while running
    const clock = `${String(Math.floor(remaining / 60)).padStart(2, "0")}:${String(remaining % 60).padStart(2, "0")}`
    const isFocus = isFocusPhase(mode, phase)
    /** stop what's running now (keeping a focus session ≥ 1 min in the history) and load / start the target */
    const switchTo = (m: Mode, p: Phase, run: boolean) => {
      if (active && isFocus) {
        const spent = total - remaining
        if (spent >= 60) logFocus(Date.now(), Math.round(spent / 60))
        else sessionKey.current = null
      }
      if (m !== mode) setModeState(m)
      setPhase(p)
      load(m, p, cfg)
      if (run) {
        sessionKey.current = crypto.randomUUID()
        setEndAt(Date.now() + minutesOf(m, p, cfg) * 60 * 1000)
      }
    }
    /** while something is running, ask first (santai copy); otherwise just switch */
    const ask = (m: Mode, p: Phase) => {
      const toFocus = isFocusPhase(m, p)
      if (!active) return switchTo(m, p, false)
      const mins = minutesOf(m, p, cfg)
      const c: Omit<Confirm, "run"> =
        isFocus && !toFocus
          ? {
              title: "Udahan dulu fokusnya?",
              desc: `Sesi fokus yang lagi jalan (sisa ${clock}) bakal disudahi, terus langsung istirahat ${mins} menit.${total - remaining >= 60 ? ` ${Math.round((total - remaining) / 60)} menit fokusmu tetap kecatat kok.` : ""}`,
              ok: "Iya, istirahat dulu",
              cancel: "Lanjut fokus",
              toBreak: true,
            }
          : !isFocus && toFocus
            ? {
                title: "Istirahatnya udah cukup?",
                desc: `Sisa istirahat ${clock} bakal dilewati, langsung balik fokus ${mins} menit.`,
                ok: "Gas, fokus lagi",
                cancel: "Masih mau rehat",
                toBreak: false,
              }
            : { title: `Pindah ke ${labelOf(m, p)}?`, desc: `Timer yang lagi jalan (sisa ${clock}) bakal dihentikan dulu.`, ok: "Iya, pindah", cancel: "Nggak jadi", toBreak: !toFocus }
      // going between focus and a break starts the new session right away; same kind of session just loads
      setConfirm({ ...c, run: () => switchTo(m, p, isFocus !== toFocus) })
    }
    const pause = () => {
      if (endAt === null) return
      setLeft(Math.max(1, Math.ceil((endAt - Date.now()) / 1000)))
      setEndAt(null)
    }
    return {
      mode,
      phase,
      cfg,
      total,
      left,
      running,
      active,
      endAt,
      done,
      closeDone,
      confirm,
      answerConfirm: (ok) => {
        const c = confirm
        setConfirm(null)
        if (ok) c?.run()
      },
      selectPhase: (p) => {
        if (p !== phase) ask(mode, p)
      },
      panel,
      openPanel: () => {
        setHidden(false)
        setPanel(true)
      },
      closePanel: () => setPanel(false),
      hidden,
      dismiss: () => {
        setPanel(false)
        setHidden(true)
      },
      pip,
      pipSupported,
      openPip,
      closePip,
      autoPip,
      setAutoPip: (v) => {
        setAutoPipState(v)
        write(PIP_KEY, v)
      },
      prefs,
      setPrefs: (p) =>
        setPrefsState((cur) => {
          const next = { ...cur, ...p }
          write(PREFS_KEY, next)
          return next
        }),
      testAlarm: () => alarm.start(false),
      clearLog: async () => {
        if (online) await api("/api/focus/sessions", { method: "DELETE" })
        write(logKey, [])
        write(pendingKey, [])
        setLog([])
      },
      ambient,
      setAmbient: (v) => {
        setAmbientState(v)
        write(AMBIENT_KEY, v)
        setAmbientVolume(v)
      },
      linked,
      log,
      start,
      pause,
      toggle: () => (running ? pause() : start()),
      reset: () => load(mode, phase, cfg),
      skip: () => ask(mode, mode === "pomo" && phase === "focus" ? "break" : "focus"),
      setMode: (m) => {
        if (m === mode) return
        longFromCycle.current = false
        ask(m, "focus")
      },
      setCfg: (c) => {
        const next = { ...cfg }
        for (const [k, v] of Object.entries(c)) next[k as keyof TimerCfg] = clampMin(v)
        setCfgState(next)
        write(CFG_KEY, next)
        if (!active) load(mode, phase, next)
      },
      link: (task) => {
        if (!active) setLinked(task)
      },
    }
  }, [
    active,
    alarm,
    ambient,
    autoPip,
    prefs,
    cfg,
    online,
    logKey,
    pendingKey,
    closeDone,
    closePip,
    confirm,
    done,
    endAt,
    hidden,
    left,
    linked,
    load,
    log,
    logFocus,
    mode,
    hydrated,
    storageScope,
    openPip,
    panel,
    phase,
    pip,
    pipSupported,
    running,
    toast,
    total,
  ])

  return (
    <TimerCtx.Provider value={value}>
      {children}
      <DoneModal done={done} cfg={cfg} onClose={closeDone} />
      <ConfirmModal confirm={confirm} onAnswer={value.answerConfirm} />
    </TimerCtx.Provider>
  )
}

/* ───────────── completion modal ───────────── */
function DoneModal({ done, cfg, onClose }: { done: Done | null; cfg: TimerCfg; onClose: (next: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useFocusTrap(!!done, ref, () => onClose(false))
  if (typeof document === "undefined") return null
  const pf = done?.mode === "pomo" && done.phase === "focus"
  const pb = done?.mode === "pomo" && done.phase === "break"
  const copy = done ? doneCopy(done, cfg) : null
  const title = copy?.title ?? ""
  const desc = copy?.desc ?? ""
  const cta = copy?.cta ?? ""
  const Icon = pf ? PartyPopper : pb ? TimerIcon : Coffee
  return createPortal(
    <AnimatePresence>
      {done && (
        <div className="fixed inset-0 z-[90] grid place-items-center px-4" role="alertdialog" aria-modal="true" aria-labelledby="ft-done-title" aria-describedby="ft-done-desc">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => onClose(false)} className="absolute inset-0 bg-[#040711]/60 backdrop-blur-sm" />
          <motion.div
            ref={ref}
            initial={{ opacity: 0, y: 30, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 300, damping: 24 }}
            className="surface relative w-full max-w-sm overflow-hidden rounded-xl p-6 text-center shadow-[var(--shadow-pop)]"
          >
            <div
              aria-hidden
              className="absolute inset-x-0 -top-24 mx-auto size-56 rounded-full opacity-60 blur-3xl"
              style={{
                background: "radial-gradient(closest-side, var(--brand-glow), transparent)",
              }}
            />
            <button onClick={() => onClose(false)} aria-label="Tutup" className="absolute top-3 right-3 grid size-8 place-items-center rounded-pill text-subtle hover:bg-muted hover:text-strong">
              <X className="size-4" />
            </button>
            <motion.span
              initial={{ scale: 0, rotate: -30 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{
                delay: 0.1,
                type: "spring",
                stiffness: 260,
                damping: 14,
              }}
              className="relative mx-auto grid size-16 place-items-center rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#38BDF8)] text-white shadow-[0_16px_36px_-12px_rgba(37,99,235,0.9)]"
            >
              <Icon className="size-7" />
            </motion.span>
            <h2 id="ft-done-title" className="relative mt-4 text-xl font-bold tracking-tight text-strong">
              {title}
            </h2>
            <p id="ft-done-desc" className="relative mt-1.5 text-sm text-body">
              {desc}
            </p>
            <div className="relative mt-6 flex gap-2">
              <button onClick={() => onClose(false)} className="h-11 flex-1 rounded-pill border border-line text-sm font-semibold text-strong hover:bg-muted">
                Nanti
              </button>
              <motion.button
                whileTap={{ scale: 0.96 }}
                onClick={() => onClose(true)}
                className="h-11 flex-[1.4] rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] text-sm font-semibold text-white shadow-[0_12px_28px_-12px_rgba(37,99,235,0.9)]"
              >
                {cta}
              </motion.button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  )
}

/* ───────────── "yakin mau ganti sesi?" ───────────── */
function ConfirmModal({ confirm, onAnswer }: { confirm: Confirm | null; onAnswer: (ok: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useFocusTrap(!!confirm, ref, () => onAnswer(false))
  if (typeof document === "undefined") return null
  return createPortal(
    <AnimatePresence>
      {confirm && (
        <div className="fixed inset-0 z-[95] grid place-items-center px-4" role="alertdialog" aria-modal="true" aria-labelledby="ft-confirm-title" aria-describedby="ft-confirm-desc">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => onAnswer(false)} className="absolute inset-0 bg-[#040711]/55 backdrop-blur-sm" />
          <motion.div
            ref={ref}
            initial={{ opacity: 0, y: 24, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 320, damping: 26 }}
            className="surface relative w-full max-w-sm overflow-hidden rounded-xl p-6 text-center shadow-[var(--shadow-pop)]"
          >
            <div
              aria-hidden
              className="absolute inset-x-0 -top-24 mx-auto size-52 rounded-full opacity-50 blur-3xl"
              style={{ background: `radial-gradient(closest-side, ${confirm.toBreak ? "var(--mk-emerald)" : "var(--brand-glow)"}, transparent)` }}
            />
            <motion.span
              initial={{ scale: 0, rotate: -25 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ delay: 0.08, type: "spring", stiffness: 260, damping: 15 }}
              className={cn(
                "relative mx-auto grid size-14 place-items-center rounded-pill text-white",
                confirm.toBreak ? "bg-[linear-gradient(135deg,#059669,#34D399)]" : "bg-[linear-gradient(135deg,#1D4ED8,#38BDF8)]"
              )}
            >
              {confirm.toBreak ? <Coffee className="size-6" /> : <TimerIcon className="size-6" />}
            </motion.span>
            <h2 id="ft-confirm-title" className="relative mt-4 text-lg font-bold tracking-tight text-strong">
              {confirm.title}
            </h2>
            <p id="ft-confirm-desc" className="relative mt-1.5 text-sm leading-relaxed text-body">
              {confirm.desc}
            </p>
            <div className="relative mt-6 flex gap-2">
              <button onClick={() => onAnswer(false)} className="h-11 flex-1 rounded-pill border border-line text-sm font-semibold text-strong hover:bg-muted">
                {confirm.cancel}
              </button>
              <motion.button
                whileTap={{ scale: 0.96 }}
                onClick={() => onAnswer(true)}
                className={cn(
                  "h-11 flex-[1.3] rounded-pill text-sm font-semibold text-white",
                  confirm.toBreak
                    ? "bg-[linear-gradient(135deg,#059669,#10B981)] shadow-[0_12px_28px_-12px_rgba(16,185,129,0.9)]"
                    : "bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] shadow-[0_12px_28px_-12px_rgba(37,99,235,0.9)]"
                )}
              >
                {confirm.ok}
              </motion.button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  )
}
