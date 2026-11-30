"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, motion } from "motion/react"
import { Coffee, PartyPopper, Timer as TimerIcon, X } from "lucide-react"
import { useBackend } from "@/components/shared/backend"
import { useToast } from "@/components/shared/toast"
import { useFocusTrap } from "@/hooks/use-focus-trap"
import { api } from "@/lib/api"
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
export type FocusLog = { at: number; min: number; task: string | null }
type Linked = { id: string; title: string } | null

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

export type Done = { mode: Mode; phase: Phase; min: number }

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
  /** Pomodoro only: jump to the focus / break phase (resets the clock) */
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

/* ───────────── alarm (WebAudio, no asset) ───────────── */
function useAlarm() {
  const ctx = useRef<AudioContext | null>(null)
  const loop = useRef<ReturnType<typeof setInterval> | null>(null)
  const stop = useCallback(() => {
    if (loop.current) clearInterval(loop.current)
    loop.current = null
  }, [])
  const start = useCallback(() => {
    stop()
    try {
      ctx.current ??= new AudioContext()
      const ac = ctx.current
      const chime = () => {
        ;[0, 0.18, 0.36].forEach((d, i) => {
          const o = ac.createOscillator()
          const g = ac.createGain()
          o.type = "sine"
          o.frequency.value = [880, 1175, 1568][i]
          const t = ac.currentTime + d
          g.gain.setValueAtTime(0.0001, t)
          g.gain.exponentialRampToValueAtTime(0.22, t + 0.02)
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45)
          o.connect(g).connect(ac.destination)
          o.start(t)
          o.stop(t + 0.5)
        })
      }
      chime()
      let n = 0
      loop.current = setInterval(() => (++n >= 6 ? stop() : chime()), 1800)
    } catch {}
  }, [stop])
  useEffect(() => stop, [stop])
  return { start, stop }
}

/* ───────────── provider (mounted once in AppShell) ───────────── */
export function FocusTimerProvider({ children }: { children: ReactNode }) {
  const online = useBackend()
  const { reload: reloadNotifs } = useNotifs()
  const [cfg, setCfgState] = useState<TimerCfg>(DEFAULT_CFG)
  const [mode, setModeState] = useState<Mode>("pomo")
  const [phase, setPhase] = useState<Phase>("focus")
  const [total, setTotal] = useState(DEFAULT_CFG.focus * 60)
  const [left, setLeft] = useState(DEFAULT_CFG.focus * 60)
  const [endAt, setEndAt] = useState<number | null>(null)
  const [linked, setLinked] = useState<Linked>(null)
  const [log, setLog] = useState<FocusLog[]>([])
  const [done, setDone] = useState<Done | null>(null)
  const [panel, setPanel] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [pip, setPip] = useState<Window | null>(null)
  const [pipSupported, setPipSupported] = useState(false)
  const [autoPip, setAutoPipState] = useState(true)
  const [ambient, setAmbientState] = useState(0)
  const toast = useToast()
  const alarm = useAlarm()
  const [hydrated, setHydrated] = useState(false)
  const running = endAt !== null
  const active = running || left < total

  // hydrate from localStorage (after mount — never during render)
  useEffect(() => {
    const t = setTimeout(() => {
      const c = read<Partial<TimerCfg>>(CFG_KEY)
      const merged = { ...DEFAULT_CFG, ...c }
      setPipSupported(!!docPip())
      setAutoPipState(read<boolean>(PIP_KEY) ?? true)
      setAmbientState(read<number>(AMBIENT_KEY) ?? 0)
      setCfgState(merged)
      setLog((read<FocusLog[]>(LOG_KEY) ?? []).slice(-200))
      const s = read<{
        mode: Mode
        phase: Phase
        total: number
        left: number
        endAt: number | null
        linked: Linked
      }>(STATE_KEY)
      if (s) {
        setModeState(s.mode)
        setPhase(s.phase)
        setTotal(s.total)
        setLinked(s.linked)
        if (s.endAt && s.endAt > Date.now()) {
          setEndAt(s.endAt)
          setLeft(Math.ceil((s.endAt - Date.now()) / 1000))
        } else setLeft(s.endAt ? s.total : s.left)
      } else {
        setTotal(merged.focus * 60)
        setLeft(merged.focus * 60)
      }
      setHydrated(true)
    }, 0)
    return () => clearTimeout(t)
  }, [])

  // persist only after hydrating, or the defaults of the first render would overwrite the saved session
  useEffect(() => {
    if (hydrated) write(STATE_KEY, { mode, phase, total, left, endAt, linked })
  }, [hydrated, mode, phase, total, left, endAt, linked])

  const finish = useCallback(() => {
    const min = Math.round(total / 60)
    setEndAt(null)
    setLeft(0)
    setDone({ mode, phase, min })
    alarm.start()
    const msg = `Sesi ${labelOf(mode, phase).toLowerCase()} ${min} menit selesai${linked && isFocusPhase(mode, phase) ? ` — ${linked.title}` : ""}.`
    if (isFocusPhase(mode, phase)) {
      setLog((l) => {
        const next = [...l, { at: Date.now(), min, task: linked?.title ?? null }].slice(-200)
        write(LOG_KEY, next)
        return next
      })
    }
    try {
      if (Notification.permission === "granted")
        new Notification("Focus Timer — Trackademia", {
          body: msg,
          icon: "/icon.svg",
        })
    } catch {}
    if (online)
      void api("/api/notifications", {
        method: "POST",
        json: { kind: "timer", message: msg },
      })
        .then(reloadNotifs)
        .catch(() => {})
  }, [alarm, linked, mode, online, phase, reloadNotifs, total])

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
    return () => host.clearInterval(id)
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
      if (!d) return
      const p: Phase = next && d.mode === "pomo" ? (d.phase === "focus" ? "break" : "focus") : d.phase
      setPhase(p)
      const s = minutesOf(d.mode, p, cfg) * 60
      setTotal(s)
      setLeft(s)
      setEndAt(next ? Date.now() + s * 1000 : null)
    },
    [alarm, cfg, done]
  )

  const value = useMemo<Ctx>(() => {
    const start = () => {
      if (running) return
      const l = left > 0 ? left : total
      setLeft(l)
      setEndAt(Date.now() + l * 1000)
      setHidden(false)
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
      selectPhase: (p) => {
        setPhase(p)
        load(mode, p, cfg)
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
      skip: () => {
        const p: Phase = mode === "pomo" && phase === "focus" ? "break" : "focus"
        setPhase(p)
        load(mode, p, cfg)
      },
      setMode: (m) => {
        setModeState(m)
        setPhase("focus")
        load(m, "focus", cfg)
      },
      setCfg: (c) => {
        const next = { ...cfg }
        for (const [k, v] of Object.entries(c)) next[k as keyof TimerCfg] = clampMin(v)
        setCfgState(next)
        write(CFG_KEY, next)
        if (!active) load(mode, phase, next)
      },
      link: setLinked,
    }
  }, [active, ambient, autoPip, cfg, closeDone, closePip, done, endAt, hidden, left, linked, load, log, mode, openPip, panel, phase, pip, pipSupported, running, total])

  return (
    <TimerCtx.Provider value={value}>
      {children}
      <DoneModal done={done} cfg={cfg} onClose={closeDone} />
    </TimerCtx.Provider>
  )
}

/* ───────────── completion modal ───────────── */
function DoneModal({ done, cfg, onClose }: { done: { mode: Mode; phase: Phase; min: number } | null; cfg: TimerCfg; onClose: (next: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useFocusTrap(!!done, ref, () => onClose(false))
  if (typeof document === "undefined") return null
  const pf = done?.mode === "pomo" && done.phase === "focus"
  const pb = done?.mode === "pomo" && done.phase === "break"
  const title = pf ? "Sesi fokus selesai!" : pb ? "Istirahat selesai!" : "Waktu habis!"
  const desc = pf
    ? `Kerja bagus! Ambil napas dulu — istirahat ${cfg.break} menit.`
    : pb
      ? `Siap kembali fokus ${cfg.focus} menit?`
      : `Sesi ${done ? labelOf(done.mode, done.phase).toLowerCase() : ""} ${done?.min ?? 0} menit selesai.`
  const cta = pf ? "Mulai istirahat" : pb ? "Fokus lagi" : "Ulangi"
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
