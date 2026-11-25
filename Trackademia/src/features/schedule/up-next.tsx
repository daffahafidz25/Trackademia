"use client"

import { AnimatePresence, motion } from "motion/react"
import { ArrowUpRight, Coffee, MapPin, Radio } from "lucide-react"
import { EASE } from "@/components/shared/primitives"
import { useSchedCatalog } from "./catalog"
import { cn } from "@/lib/utils"
import { DAYS, GRID_END, GRID_START, fmt, fmtCountdown, fmtDuration, fmtRange, nextUp, type Clock, type Session } from "./data"

/**
 * Focal "Kelas berikutnya" card in the hero: live session with progress, or a countdown to the next one,
 * plus a 07–18 strip of today's classes with a now-marker.
 */
export function UpNext({ sessions, clock, onOpen }: { sessions: Session[]; clock: Clock | null; onOpen: (s: Session) => void }) {
  const { course } = useSchedCatalog()
  const info = clock ? nextUp(sessions, clock) : null
  const today = clock ? sessions.filter((s) => s.day === clock.day).sort((a, b) => a.start - b.start) : []
  const focus = info?.live ?? info?.next ?? null
  const todayMin = today.reduce((a, s) => a + (s.end - s.start), 0)
  const span = GRID_END - GRID_START

  return (
    <div className="glass relative w-full overflow-hidden rounded-xl p-5 lg:w-[360px]">
      <div aria-hidden className="pointer-events-none absolute -top-16 -right-16 size-44 rounded-full opacity-60 blur-2xl transition-colors duration-700" style={{ background: `radial-gradient(closest-side, color-mix(in oklab, ${focus ? course(focus.subject).color : "var(--brand-glow)"} 45%, transparent), transparent)` }} />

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
            aria-label={`Lihat detail ${course(focus.subject).name}`}
          >
            <div className="flex items-start gap-3">
              <span className="mt-1 h-10 w-1 shrink-0 rounded-full" style={{ background: course(focus.subject).color }} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg leading-tight font-bold tracking-tight text-strong">{course(focus.subject).name}</p>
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
                    style={{ background: `linear-gradient(90deg, ${course(focus.subject).color}, var(--brand-glow))` }}
                    initial={{ width: 0 }}
                    animate={{ width: `${((clock.min - focus.start) / (focus.end - focus.start)) * 100}%` }}
                    transition={{ duration: 1, ease: EASE }}
                  />
                </div>
                <p className="num mt-1.5 text-[11px] text-subtle">Sisa {fmtCountdown(focus.end - clock.min)}{info.next && info.inDays === 0 ? ` · berikutnya ${course(info.next.subject).short} ${fmt(info.next.start)}` : ""}</p>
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
          <span className="font-semibold text-strong">Hari ini{clock && clock.day < 6 ? `, ${DAYS[clock.day]}` : ""}</span>
          <span className="num text-subtle">{today.length ? `${today.length} kelas · ${fmtDuration(todayMin)}` : "Tidak ada kelas"}</span>
        </div>
        <div className="relative mt-2.5 h-7 overflow-hidden rounded-md bg-muted">
          {today.map((s, i) => (
            <motion.span
              key={s.id}
              title={`${course(s.subject).short} ${fmtRange(s)}`}
              className={cn("absolute inset-y-1 rounded-[5px]", clock && s.end <= clock.min && "opacity-45")}
              style={{ left: `${((s.start - GRID_START) / span) * 100}%`, width: `${((s.end - s.start) / span) * 100}%`, background: course(s.subject).color }}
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
          {clock && clock.min > GRID_START && clock.min < GRID_END && (
            <motion.span layout className="absolute inset-y-0 w-0.5 bg-strong shadow-[0_0_8px_var(--brand-glow)]" style={{ left: `${((clock.min - GRID_START) / span) * 100}%` }} />
          )}
        </div>
        <div className="num relative mt-1 h-3 text-[10px] text-subtle">
          {[7, 10, 13, 16, 18].map((h) => (
            <span key={h} className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full" style={{ left: `${((h * 60 - GRID_START) / span) * 100}%` }}>
              {String(h).padStart(2, "0")}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
