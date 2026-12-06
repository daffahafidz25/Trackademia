"use client"

import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { ArrowUpRight, ChevronDown, Coffee, MapPin, Radio } from "lucide-react"
import { EASE } from "@/components/shared/primitives"
import { useSchedCatalog } from "./catalog"
import { cn } from "@/lib/utils"
import { DAYS, countLabel, fmt, gridRange, fmtCountdown, fmtDuration, fmtRange, nextUp, type Clock, type Session } from "./data"

/**
 * "Kelas berikutnya" card (shown in the header popup): live session with progress, or a countdown to the next one,
 * plus a 07–18 strip of today's classes with a now-marker.
 */
export function UpNext({ sessions, clock, onOpen, className }: { sessions: Session[]; clock: Clock | null; onOpen: (s: Session) => void; className?: string }) {
  const { ofSession } = useSchedCatalog()
  const info = clock ? nextUp(sessions, clock) : null
  const today = clock ? sessions.filter((s) => s.day === clock.day).sort((a, b) => a.start - b.start) : []
  const focus = info?.live ?? info?.next ?? null
  const todayMin = today.reduce((a, s) => a + (s.end - s.start), 0)
  const { start: G0, end: G1 } = gridRange(sessions)
  const span = G1 - G0
  const ticks = [G0 / 60, ...[9, 12, 15, 18, 21].filter((h) => h > G0 / 60 + 1 && h < G1 / 60 - 1), G1 / 60]

  return (
    <div className={cn("glass relative w-full overflow-hidden rounded-xl p-5", className)}>
      <div aria-hidden className="pointer-events-none absolute -top-16 -right-16 size-44 rounded-full opacity-60 blur-2xl transition-colors duration-700" style={{ background: `radial-gradient(closest-side, color-mix(in oklab, ${focus ? ofSession(focus).color : "var(--brand-glow)"} 45%, transparent), transparent)` }} />

      <div className="relative flex items-center justify-between">
        <p className="text-[11px] font-bold tracking-[0.12em] text-subtle uppercase">{info?.live ? "Sedang berlangsung" : "Kelas berikutnya"}</p>
        {info?.live ? (
          <span className="flex items-center gap-1.5 rounded-pill bg-mk-rose/12 px-2 py-0.5 text-[10px] font-bold text-mk-rose uppercase">
            <Radio className="size-3 animate-pulse" /> Live
          </span>
        ) : (
          info?.next && (
            <span className="num rounded-pill bg-brand-soft px-2 py-0.5 text-[11px] font-semibold text-brand dark:text-glow">
              {info.inDays === 0 ? `dalam ${fmtCountdown(info.inMin)}` : info.inDays === 1 ? `Besok ${fmt(info.next.start)}` : `${DAYS[info.next.day]} ${fmt(info.next.start)}`}
            </span>
          )
        )}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {!clock ? (
          <motion.div key="skeleton" exit={{ opacity: 0 }} className="relative mt-3 space-y-2">
            <div className="h-6 w-2/3 animate-pulse rounded-md bg-line" />
            <div className="h-4 w-1/2 animate-pulse rounded-md bg-line" />
          </motion.div>
        ) : focus ? (
          <motion.button
            key={focus.id}
            initial={{ opacity: 0, y: 10, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.5, ease: EASE }}
            onClick={() => onOpen(focus)}
            className="group relative mt-3 block w-full text-left"
            aria-label={`Lihat detail ${ofSession(focus).name}`}
          >
            <div className="flex items-start gap-3">
              <span className="mt-1 h-10 w-1 shrink-0 rounded-full" style={{ background: ofSession(focus).color }} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg leading-tight font-bold tracking-tight text-strong">{ofSession(focus).name}</p>
                <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-body">
                  <span className="num font-semibold text-strong">{fmtRange(focus)}</span>
                  <span className="text-subtle">·</span>
                  <MapPin className="size-3 shrink-0 text-subtle" />
                  <span className="truncate">{focus.room}</span>
                </p>
              </div>
              <ArrowUpRight className="size-4 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-strong" />
            </div>
            {info?.live && (
              <div className="mt-3">
                <div className="h-1.5 overflow-hidden rounded-full bg-line">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ background: `linear-gradient(90deg, ${ofSession(focus).color}, var(--brand-glow))` }}
                    initial={{ width: 0 }}
                    animate={{ width: `${((clock.min - focus.start) / (focus.end - focus.start)) * 100}%` }}
                    transition={{ duration: 1, ease: EASE }}
                  />
                </div>
                <p className="num mt-1.5 text-[11px] text-subtle">Sisa {fmtCountdown(focus.end - clock.min)}{info.next && info.inDays === 0 ? ` · berikutnya ${ofSession(info.next).short} ${fmt(info.next.start)}` : ""}</p>
              </div>
            )}
          </motion.button>
        ) : (
          <motion.p key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="relative mt-3 text-sm text-body">
            Belum ada jadwal. Tambahkan kelas pertamamu.
          </motion.p>
        )}
      </AnimatePresence>

      {/* today strip */}
      <div className="relative mt-5 border-t border-line pt-4">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-strong">Hari ini{clock ? `, ${DAYS[clock.day]}` : ""}</span>
          <span className="num text-subtle">{today.length ? `${countLabel(today)} · ${fmtDuration(todayMin)}` : "Tidak ada kelas"}</span>
        </div>
        <div className="relative mt-2.5 h-7 overflow-hidden rounded-md bg-muted">
          {today.map((s, i) => (
            <motion.span
              key={s.id}
              title={`${ofSession(s).short} ${fmtRange(s)}`}
              className={cn("absolute inset-y-1 rounded-[5px]", clock && s.end <= clock.min && "opacity-45")}
              style={{ left: `${((s.start - G0) / span) * 100}%`, width: `${((s.end - s.start) / span) * 100}%`, background: ofSession(s).color }}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ delay: 0.2 + i * 0.08, duration: 0.6, ease: EASE }}
            />
          ))}
          {!today.length && clock && (
            <span className="absolute inset-0 flex items-center justify-center gap-1.5 text-[11px] text-subtle">
              <Coffee className="size-3.5" /> Hari bebas — waktunya nyicil tugas
            </span>
          )}
          {clock && clock.min > G0 && clock.min < G1 && (
            <motion.span layout className="absolute inset-y-0 w-0.5 bg-strong shadow-[0_0_8px_var(--brand-glow)]" style={{ left: `${((clock.min - G0) / span) * 100}%` }} />
          )}
        </div>
        <div className="num relative mt-1 h-3 text-[10px] text-subtle">
          {ticks.map((h) => (
            <span key={h} className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full" style={{ left: `${((h * 60 - G0) / span) * 100}%` }}>
              {String(h).padStart(2, "0")}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

/**
 * Compact header chip — "Berikutnya · Matdis 08:00" (or a live badge) — that opens the full UpNext card as a popup.
 * Closes on outside click / Esc, and after picking the class.
 */
export function NextClassPopover({ sessions, clock, onOpen }: { sessions: Session[]; clock: Clock | null; onOpen: (s: Session) => void }) {
  const { ofSession } = useSchedCatalog()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const info = clock ? nextUp(sessions, clock) : null
  const focus = info?.live ?? info?.next ?? null

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    document.addEventListener("pointerdown", onDown)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("pointerdown", onDown)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])

  const when = info?.live
    ? `sisa ${fmtCountdown(info.live.end - (clock?.min ?? 0))}`
    : info?.next
      ? info.inDays === 0
        ? `dalam ${fmtCountdown(info.inMin)}`
        : info.inDays === 1
          ? `besok ${fmt(info.next.start)}`
          : `${DAYS[info.next.day]} ${fmt(info.next.start)}`
      : ""

  return (
    <div ref={ref} className="relative min-w-0 flex-1 sm:flex-none">
      <motion.button
        type="button"
        whileTap={{ scale: 0.96 }}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={cn(
          "flex h-10 w-full items-center gap-2 rounded-pill sm:w-auto sm:max-w-[19rem] border bg-[var(--bg-surface-solid)] pr-3 pl-3.5 text-sm transition-colors",
          open ? "border-brand/50" : "border-line hover:border-brand/40"
        )}
      >
        <span className="relative flex size-2 shrink-0">
          {info?.live && <span className="absolute inline-flex size-full animate-ping rounded-full bg-mk-rose opacity-70" />}
          <span className="relative size-2 rounded-full" style={{ background: info?.live ? "var(--mk-rose)" : focus ? ofSession(focus).color : "var(--text-muted)" }} />
        </span>
        {!clock ? (
          <span className="h-3.5 w-36 animate-pulse rounded bg-line" />
        ) : focus ? (
          <span className="flex min-w-0 items-baseline gap-1.5">
            <span className="hidden shrink-0 text-xs font-semibold text-subtle sm:inline">{info?.live ? "Sedang" : "Berikutnya"}</span>
            <span className="truncate font-bold text-strong">{ofSession(focus).short}</span>
            <span className="num hidden shrink-0 text-xs text-brand sm:inline dark:text-glow">{when}</span>
            <span className="num shrink-0 text-xs text-brand sm:hidden dark:text-glow">{info?.live ? when.replace("sisa ", "") : fmt(focus.start)}</span>
          </span>
        ) : (
          <span className="text-xs font-semibold text-subtle">Belum ada kelas</span>
        )}
        <motion.span animate={{ rotate: open ? 180 : 0 }} className="ml-auto shrink-0 text-subtle sm:ml-0">
          <ChevronDown className="size-4" />
        </motion.span>
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Kelas berikutnya"
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.25, ease: EASE }}
            className="absolute top-full left-0 z-40 mt-2 w-[min(22rem,calc(100vw-1.5rem))] origin-top-left sm:right-0 sm:left-auto sm:origin-top-right"
          >
            <UpNext
              sessions={sessions}
              clock={clock}
              // solid surface: it floats over dense cards, so it must stay readable (Design Brief: ≥ 88 % opacity)
              className="bg-popover shadow-[var(--shadow-pop)]"
              onOpen={(s) => {
                setOpen(false)
                onOpen(s)
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
