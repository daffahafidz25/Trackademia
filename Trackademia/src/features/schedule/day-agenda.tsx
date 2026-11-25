"use client"

import { Fragment } from "react"
import { AnimatePresence, motion } from "motion/react"
import { AlertTriangle, CheckCircle2, Coffee, MapPin, Plus, Timer, UserRound } from "lucide-react"
import { EASE } from "@/components/shared/primitives"
import { useSchedCatalog } from "./catalog"
import { cn } from "@/lib/utils"
import { DAYS, DAYS_SHORT, fmt, fmtCountdown, fmtDuration, statusOf, type Clock, type DayIndex, type Session } from "./data"

type Props = {
  sessions: Session[]
  allSessions: Session[]
  conflicts: Set<string>
  day: DayIndex
  setDay: (d: DayIndex) => void
  dates: Date[] | null
  clock: Clock | null
  onSelect: (s: Session) => void
  onAdd: (d: DayIndex) => void
  onFocus: (min: number, after: Session) => void
}

/** Daily agenda: day tabs, vertical timeline with gaps (→ focus session), clashes and a now-marker. */
export function DayAgenda({ sessions, allSessions, conflicts, day, setDay, dates, clock, onSelect, onAdd, onFocus }: Props) {
  const { course } = useSchedCatalog()
  const list = sessions.filter((s) => s.day === day).sort((a, b) => a.start - b.start)
  const total = list.reduce((a, s) => a + (s.end - s.start), 0)
  const isToday = clock?.day === day
  const nowIdx = isToday && clock ? list.findIndex((s) => s.end > clock.min) : -1

  return (
    <div className="surface rounded-xl p-3 sm:p-5">
      {/* day tabs */}
      <div role="tablist" aria-label="Pilih hari" className="grid grid-cols-6 gap-1 rounded-lg bg-muted p-1">
        {([0, 1, 2, 3, 4, 5] as DayIndex[]).map((d) => {
          const n = allSessions.filter((s) => s.day === d).length
          const active = d === day
          const today = clock?.day === d
          return (
            <motion.button
              key={d}
              role="tab"
              aria-selected={active}
              whileTap={{ scale: 0.94 }}
              onClick={() => setDay(d)}
              className={cn("relative flex flex-col items-center gap-0.5 rounded-md py-2 text-[11px] font-semibold transition-colors", active ? "text-white" : "text-body hover:text-strong")}
            >
              {active && <motion.span layoutId="day-pill" className="absolute inset-0 rounded-md bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] shadow-[0_10px_22px_-10px_rgba(37,99,235,0.9)]" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
              <span className="relative">{DAYS_SHORT[d]}</span>
              <span className={cn("num relative text-base leading-none font-bold", !active && (today ? "text-brand dark:text-glow" : "text-strong"))}>{dates ? dates[d].getDate() : "–"}</span>
              <span className="relative flex h-1.5 gap-0.5">
                {Array.from({ length: Math.min(n, 4) }).map((_, i) => (
                  <span key={i} className={cn("size-1 rounded-full", active ? "bg-white/80" : "bg-brand/50 dark:bg-glow/60")} />
                ))}
              </span>
            </motion.button>
          )
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={day} initial={{ opacity: 0, x: 16, filter: "blur(6px)" }} animate={{ opacity: 1, x: 0, filter: "blur(0px)" }} exit={{ opacity: 0, x: -16, filter: "blur(6px)" }} transition={{ duration: 0.4, ease: EASE }}>
          {/* summary */}
          <div className="mt-5 flex flex-wrap items-end justify-between gap-2 px-1">
            <div>
              <h3 className="text-xl font-bold tracking-tight text-strong">
                {DAYS[day]}
                {isToday && <span className="ml-2 font-serif text-lg font-normal italic text-brand dark:text-glow">hari ini</span>}
              </h3>
              <p className="num mt-0.5 text-xs text-subtle">{list.length ? `${list.length} kelas · ${fmtDuration(total)} · ${fmt(list[0].start)}–${fmt(Math.max(...list.map((s) => s.end)))}` : "Tidak ada kelas"}</p>
            </div>
            <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }} onClick={() => onAdd(day)} className="flex h-9 items-center gap-1.5 rounded-pill border border-line bg-[var(--bg-surface-solid)] px-3.5 text-xs font-semibold text-strong hover:border-brand/40">
              <Plus className="size-3.5" /> Tambah di {DAYS[day]}
            </motion.button>
          </div>

          {list.length === 0 ? (
            <div className="mt-6 grid place-items-center rounded-lg border border-dashed border-line px-6 py-14 text-center">
              <motion.span animate={{ y: [0, -8, 0], rotate: [0, -4, 0] }} transition={{ repeat: Infinity, duration: 3.2, ease: "easeInOut" }} className="grid size-16 place-items-center rounded-2xl bg-[linear-gradient(135deg,var(--mk-teal),var(--mk-sky))] text-white shadow-[0_18px_36px_-14px_rgba(2,132,199,0.8)]">
                <Coffee className="size-7" />
              </motion.span>
              <p className="mt-4 text-base font-bold text-strong">Tidak ada kelas</p>
              <p className="mt-1 max-w-xs text-sm text-body">Hari yang pas buat nyicil tugas atau sekadar istirahat. Kamu juga bisa menambah kelas pengganti.</p>
            </div>
          ) : (
            <ol className="relative mt-5">
              <span aria-hidden className="absolute top-5 bottom-5 left-[69.5px] w-px bg-[linear-gradient(var(--border-glass),var(--border-glass))] sm:left-[85.5px]" />
              {list.map((s, i) => {
                const prev = list[i - 1]
                const gap = prev ? s.start - prev.end : 0
                const st = statusOf(s, clock)
                const clash = conflicts.has(s.id)
                const color = course(s.subject).color
                const c = course(s.subject)
                const live = st === "live"
                return (
                  <Fragment key={s.id}>
                    {/* connector between sessions */}
                    {prev && (
                      <li className="relative flex min-h-5 items-center py-1.5 pl-[88px] sm:pl-[108px]">
                        {gap < 0 ? (
                          <span className="flex items-center gap-1.5 rounded-pill bg-mk-rose/12 px-2.5 py-1 text-[11px] font-semibold text-mk-rose">
                            <AlertTriangle className="size-3.5" /> Bentrok {fmtDuration(-gap)}
                          </span>
                        ) : gap >= 20 ? (
                          <span className="flex flex-wrap items-center gap-2 text-[11px] text-subtle">
                            <span className="num">Jeda {fmtDuration(gap)}</span>
                            {gap >= 50 && (
                              <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }} onClick={() => onFocus(gap, prev)} className="flex items-center gap-1 rounded-pill bg-brand-soft px-2 py-0.5 font-semibold text-brand dark:text-glow">
                                <Timer className="size-3" /> Isi dengan sesi fokus
                              </motion.button>
                            )}
                          </span>
                        ) : null}
                      </li>
                    )}
                    {i === nowIdx && clock && clock.min < s.start && <NowMarker min={clock.min} />}
                    <motion.li
                      layout
                      initial={{ opacity: 0, y: 18 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.06 * i, duration: 0.5, ease: EASE }}
                      className="relative flex gap-3 sm:gap-4"
                    >
                      <div className="w-[52px] shrink-0 pt-3 text-right sm:w-[64px]">
                        <p className={cn("num text-sm font-bold", st === "past" ? "text-subtle" : "text-strong")}>{fmt(s.start)}</p>
                        <p className="num text-[11px] text-subtle">{fmt(s.end)}</p>
                      </div>
                      <span className="relative mt-4 flex size-3 shrink-0 items-center justify-center">
                        {live && <span className="absolute inline-flex size-full animate-ping rounded-full opacity-60" style={{ background: color }} />}
                        <span className="relative size-3 rounded-full ring-4 ring-[var(--bg-surface-solid)]" style={{ background: st === "past" ? "var(--text-muted)" : color }} />
                      </span>
                      <motion.button
                        whileHover={{ y: -2 }}
                        whileTap={{ scale: 0.985 }}
                        onClick={() => onSelect(s)}
                        className={cn(
                          "group relative min-w-0 flex-1 overflow-hidden rounded-lg border p-3.5 text-left transition-shadow hover:shadow-[var(--shadow-pop)] sm:p-4",
                          clash ? "border-mk-rose/50" : "border-line",
                          st === "past" && "opacity-60"
                        )}
                        style={{ background: `linear-gradient(110deg, color-mix(in oklab, ${color} ${live ? 20 : 11}%, var(--bg-surface-solid)), var(--bg-surface-solid) 70%)` }}
                      >
                        <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ background: color }} />
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <p className="text-[15px] font-bold tracking-tight text-strong">{c.name}</p>
                          <TypeChip s={s} />
                          {clash && (
                            <span className="flex items-center gap-1 rounded-pill bg-mk-rose/12 px-1.5 py-0.5 text-[10px] font-bold text-mk-rose">
                              <AlertTriangle className="size-3" /> Bentrok
                            </span>
                          )}
                          {st === "past" && (
                            <span className="ml-auto flex items-center gap-1 text-[10px] font-semibold text-subtle">
                              <CheckCircle2 className="size-3.5" /> Selesai
                            </span>
                          )}
                          {live && <span className="ml-auto rounded-pill bg-mk-rose px-2 py-0.5 text-[10px] font-bold text-white uppercase">Live</span>}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-body">
                          <span className="flex items-center gap-1.5">
                            <MapPin className="size-3.5 text-subtle" /> {s.room}
                          </span>
                          {c.lecturer && (
                            <span className="flex items-center gap-1.5">
                              <UserRound className="size-3.5 text-subtle" /> {c.lecturer}
                            </span>
                          )}
                        </div>
                        {live && clock && (
                          <div className="mt-3">
                            <div className="h-1.5 overflow-hidden rounded-full bg-line">
                              <motion.div className="h-full rounded-full" style={{ background: color }} initial={{ width: 0 }} animate={{ width: `${((clock.min - s.start) / (s.end - s.start)) * 100}%` }} transition={{ duration: 0.9, ease: EASE }} />
                            </div>
                            <p className="num mt-1 text-[11px] text-subtle">Sisa {fmtCountdown(s.end - clock.min)}</p>
                          </div>
                        )}
                      </motion.button>
                    </motion.li>
                  </Fragment>
                )
              })}
              {isToday && clock && nowIdx === -1 && <NowMarker min={clock.min} done />}
            </ol>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

function NowMarker({ min, done }: { min: number; done?: boolean }) {
  return (
    <motion.li layout initial={{ opacity: 0, scaleX: 0.6 }} animate={{ opacity: 1, scaleX: 1 }} className="relative my-2 flex origin-left items-center gap-2 pl-[40px] sm:pl-[52px]">
      <span className="num rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#38BDF8)] px-2 py-0.5 text-[10px] font-bold text-white shadow-[0_6px_16px_-6px_rgba(37,99,235,0.9)]">{fmt(min)}</span>
      <span className="h-0.5 flex-1 rounded-full bg-[linear-gradient(90deg,#38BDF8,transparent)]" />
      <span className="text-[10px] font-semibold text-subtle">{done ? "Kelas hari ini selesai" : "Sekarang"}</span>
    </motion.li>
  )
}

export function TypeChip({ s, className }: { s: Pick<Session, "type" | "subject">; className?: string }) {
  const { course } = useSchedCatalog()
  const color = course(s.subject).color
  return (
    <span
      className={cn("rounded-pill px-2 py-0.5 text-[10px] font-bold", className)}
      style={{ color: `color-mix(in oklab, ${color} 72%, var(--text-strong))`, background: `color-mix(in oklab, ${color} 14%, transparent)` }}
    >
      {s.type}
    </span>
  )
}
