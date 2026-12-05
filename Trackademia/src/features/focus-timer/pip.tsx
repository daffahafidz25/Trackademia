"use client"

import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import { Maximize2, Minimize2, Pause, Play, RotateCcw, SkipForward, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { doneCopy, isFocusPhase, labelOf, useFocusTimer } from "./timer"
import { ClockText, ModePills, PhaseSwitch, TimerRing, btnGhost, btnPrimary, fmtClock } from "./timer-ui"

const SIZES = { compact: [300, 150], normal: [320, 380], large: [420, 560] } as const

/** Renders the timer into the Document Picture-in-Picture window (always on top, visible over other tabs/apps). */
export function FocusPip() {
  const { pip } = useFocusTimer()
  if (!pip) return null
  return createPortal(<PipView win={pip} />, pip.document.body)
}

function PipView({ win }: { win: Window }) {
  const t = useFocusTimer()
  const [size, setSize] = useState({ w: win.innerWidth, h: win.innerHeight })
  useEffect(() => {
    const onResize = () => setSize({ w: win.innerWidth, h: win.innerHeight })
    win.addEventListener("resize", onResize)
    return () => win.removeEventListener("resize", onResize)
  }, [win])

  const compact = size.h < 240
  const large = size.w >= 380 && size.h >= 500
  const focus = isFocusPhase(t.mode, t.phase)
  const resize = (k: keyof typeof SIZES) => {
    try {
      win.resizeTo(SIZES[k][0], SIZES[k][1])
    } catch {}
  }

  // session finished: big, clear call to action (the main tab also rings the alarm)
  // "yakin mau ganti sesi?" — answered right here when the user is looking at the pop-up
  if (t.confirm)
    return (
      <main className="grid min-h-screen place-items-center bg-canvas p-4 text-center font-sans">
        <div>
          <p className="text-3xl">{t.confirm.toBreak ? "☕" : "🎯"}</p>
          <h1 className="mt-2 text-base font-bold text-strong">{t.confirm.title}</h1>
          <p className="mt-1 text-xs leading-relaxed text-body">{t.confirm.desc}</p>
          <div className="mt-4 flex justify-center gap-2">
            <button onClick={() => t.answerConfirm(false)} className="h-10 rounded-pill border border-line px-4 text-sm font-semibold text-strong">
              {t.confirm.cancel}
            </button>
            <button onClick={() => t.answerConfirm(true)} className={cn(btnPrimary, "h-10 px-5 text-sm")}>
              {t.confirm.ok}
            </button>
          </div>
        </div>
      </main>
    )

  if (t.done) {
    const copy = doneCopy(t.done, t.cfg)
    return (
      <main className="grid min-h-screen place-items-center bg-canvas p-4 text-center font-sans">
        <div>
          <p className="text-3xl">{copy.emoji}</p>
          <h1 className="mt-2 text-lg font-bold text-strong">{copy.title}</h1>
          <p className="mt-1 text-xs text-body">{copy.desc}</p>
          <div className="mt-4 flex justify-center gap-2">
            <button onClick={() => t.closeDone(false)} className="h-10 rounded-pill border border-line px-4 text-sm font-semibold text-strong">
              Nanti
            </button>
            <button onClick={() => t.closeDone(true)} className={cn(btnPrimary, "h-10 px-5 text-sm")}>
              {copy.cta}
            </button>
          </div>
        </div>
      </main>
    )
  }

  const controls = (big: boolean) => (
    <div className="flex items-center justify-center gap-2">
      {!compact && (
        <button onClick={t.reset} aria-label="Reset timer" title="Reset" className={cn(btnGhost, big ? "size-11" : "size-9")}>
          <RotateCcw className="size-4" />
        </button>
      )}
      <button
        onClick={t.toggle}
        aria-label={t.running ? "Jeda timer" : "Mulai timer"}
        className={cn(btnPrimary, compact ? "size-10" : big ? "h-12 min-w-32 px-6 text-sm" : "h-10 min-w-24 px-4 text-sm")}
      >
        {t.running ? <Pause className="size-4" /> : <Play className="size-4" />}
        {!compact && (t.running ? "Jeda" : t.active ? "Lanjut" : "Mulai")}
      </button>
      {!compact && (
        <button onClick={t.skip} aria-label="Lewati sesi" title="Lewati" className={cn(btnGhost, big ? "size-11" : "size-9")}>
          <SkipForward className="size-4" />
        </button>
      )}
    </div>
  )

  const toolbar = (
    <div className="flex items-center gap-1">
      <button
        onClick={() => resize(compact ? "normal" : large ? "normal" : "large")}
        aria-label={large ? "Perkecil" : "Perbesar"}
        title={large ? "Perkecil" : "Perbesar"}
        className="grid size-7 place-items-center rounded-pill text-subtle hover:bg-muted hover:text-strong"
      >
        {large ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
      </button>
      {!compact && (
        <button onClick={() => resize("compact")} aria-label="Mode ringkas" title="Mode ringkas" className="grid size-7 place-items-center rounded-pill text-subtle hover:bg-muted hover:text-strong">
          <span className="block h-0.5 w-3 rounded bg-current" />
        </button>
      )}
      <button onClick={() => win.close()} aria-label="Tutup pop-up" title="Tutup" className="grid size-7 place-items-center rounded-pill text-subtle hover:bg-muted hover:text-mk-rose">
        <X className="size-3.5" />
      </button>
    </div>
  )

  if (compact)
    return (
      <main className="flex min-h-screen items-center gap-3 bg-canvas px-3 font-sans">
        <TimerRing size={64} stroke={6}>
          <span className={cn("size-2 rounded-full", focus ? "bg-brand" : "bg-mk-emerald", t.running && "animate-pulse")} />
        </TimerRing>
        <div className="min-w-0 flex-1">
          <p className="num text-3xl leading-none font-semibold text-strong">{fmtClock(t.left)}</p>
          <p className="mt-1 truncate text-[11px] text-subtle">{t.linked?.title ?? labelOf(t.mode, t.phase)}</p>
        </div>
        {controls(false)}
        <div className="absolute top-1 right-1">{toolbar}</div>
      </main>
    )

  return (
    <main className="relative flex min-h-screen flex-col bg-canvas p-4 font-sans">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-20 left-1/2 size-56 -translate-x-1/2 rounded-full opacity-40 blur-3xl"
        style={{ background: `radial-gradient(closest-side, ${focus ? "var(--brand-primary)" : "var(--mk-emerald)"}, transparent)` }}
      />
      <header className="relative flex items-center gap-2">
        <p className={cn("flex-1 text-xs font-bold tracking-[0.16em] uppercase", focus ? "text-brand dark:text-glow" : "text-mk-emerald")}>{labelOf(t.mode, t.phase)}</p>
        {toolbar}
      </header>
      {large && (
        <div className="relative mt-3 space-y-2">
          <ModePills compact />
          <PhaseSwitch />
        </div>
      )}
      <div className="relative grid flex-1 place-items-center py-2">
        <TimerRing size={large ? 230 : 170} stroke={large ? 13 : 10}>
          <div>
            <ClockText className={cn("num leading-none font-semibold tracking-tight text-strong", large ? "text-6xl" : "text-[2.6rem]")} />
            <p className="mt-1.5 text-[11px] text-subtle">{t.running ? "Sedang berjalan" : t.active ? "Dijeda" : `${Math.round(t.total / 60)} menit`}</p>
          </div>
        </TimerRing>
      </div>
      {t.linked && <p className="relative mb-2 truncate text-center text-xs font-semibold text-body">📌 {t.linked.title}</p>}
      <div className="relative">{controls(large)}</div>
    </main>
  )
}
