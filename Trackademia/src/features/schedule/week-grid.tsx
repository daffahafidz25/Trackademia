"use client"

import { useState, type MouseEvent } from "react"
import { AnimatePresence, motion } from "motion/react"
import { AlertTriangle, Check, Flag, MoonStar, Plus } from "lucide-react"
import { EASE } from "@/components/shared/primitives"
import { useSchedCatalog } from "./catalog"
import { useCourses } from "@/components/shared/courses"
import { isDone, type Task } from "@/features/tasks/data"
import { cn } from "@/lib/utils"
import { DAYS, WEEK, countLabel, DAYS_SHORT, GRID_END, sameDay, fmt, gridRange, fmtRange, layoutLanes, statusOf, type Clock, type DayIndex, type Session } from "./data"


type Props = {
  sessions: Session[]
  conflicts: Set<string>
  match: (s: Session) => boolean
  dates: Date[] | null
  /** clock, only when the visible week is the current week */
  clock: Clock | null
  onSelect: (s: Session) => void
  onSlot: (day: DayIndex, start: number) => void
  /** tugas whose deadline falls in the visible week are pinned on the grid */
  tasks?: Task[]
  onTask?: (t: Task) => void
  /** per day column: the date lies outside the masa perkuliahan (libur) — no kuliah shown there */
  off?: boolean[]
}

type Due = { task: Task; day: number; min: number }

/** Weekly time grid (Sen–Jum, + Sab when used): lanes for overlaps, now-line, click empty slot to add. */
export function WeekGrid({ sessions, conflicts, match, dates, clock, onSelect, onSlot, tasks = [], onTask, off }: Props) {
  const { ofSession } = useSchedCatalog()
  const { courseOf } = useCourses()
  // deadlines of the visible week (Senin … Minggu)
  const dues: Due[] = dates
    ? tasks.flatMap((task) => {
        const d = new Date(task.deadline)
        const day = dates.findIndex((x) => sameDay(x, d))
        return day < 0 ? [] : [{ task, day, min: d.getHours() * 60 + d.getMinutes() }]
      })
    : []
  const days = WEEK
  const dueColor = (t: Task) => (isDone(t) ? "var(--mk-emerald)" : t.subject ? courseOf(t.subject).color : "var(--mk-rose)")
  const [ghost, setGhost] = useState<{ day: DayIndex; min: number } | null>(null)
  // 07–18 by default; widens (to 06–23 at most) when a kelas malam / kegiatan needs it
  const { start: G0, end: G1 } = gridRange(sessions)
  const inGrid = (x: Due) => x.min >= G0 && x.min < G1
  const late = dues.filter((x) => !inGrid(x))
  const HOURS = Array.from({ length: (G1 - G0) / 60 + 1 }, (_, i) => G0 / 60 + i)
  /** offset (hours from G0) → CSS length using the responsive --hh (hour height) variable */
  const y = (min: number) => `calc(var(--hh) * ${(min - G0) / 60})`

  const slotAt = (e: MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const hh = r.height / ((G1 - G0) / 60)
    const min = G0 + Math.floor(((e.clientY - r.top) / hh) * 2) * 30
    return Math.min(Math.max(min, G0), G1 - 60)
  }

  return (
    <div className="surface overflow-hidden rounded-xl p-2 [--hh:52px] sm:p-4 sm:[--hh:60px]">
      {/* header */}
      <div className="grid grid-cols-[34px_repeat(var(--cols),minmax(0,1fr))] gap-1 pb-2 sm:grid-cols-[48px_repeat(var(--cols),minmax(0,1fr))] sm:gap-2" style={{ "--cols": days.length } as React.CSSProperties}>
        <span />
        {days.map((d) => {
          const today = clock?.day === d
          const dayList = off?.[d] ? [] : sessions.filter((s) => s.day === d)
          const n = dayList.length
          return (
            <div key={d} className="flex flex-col items-center gap-1 py-1">
              <span className={cn("text-[11px] font-semibold", today ? "text-brand dark:text-glow" : "text-subtle")}>
                <span className="sm:hidden">{DAYS_SHORT[d]}</span>
                <span className="hidden sm:inline">{DAYS[d]}</span>
              </span>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={dates ? dates[d].getTime() : "x"}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.35, ease: EASE }}
                  className={cn(
                    "num grid size-8 place-items-center rounded-pill text-sm font-bold",
                    today ? "bg-[linear-gradient(135deg,#1D4ED8,#38BDF8)] text-white shadow-[0_8px_20px_-8px_rgba(37,99,235,0.9)]" : "text-strong"
                  )}
                >
                  {dates ? dates[d].getDate() : "–"}
                </motion.span>
              </AnimatePresence>
              <span className="num hidden text-[10px] text-subtle sm:block">{off?.[d] ? "libur" : n ? countLabel(dayList) : "kosong"}</span>
            </div>
          )
        })}
      </div>

      {/* body */}
      <div className="grid grid-cols-[34px_repeat(var(--cols),minmax(0,1fr))] gap-1 sm:grid-cols-[48px_repeat(var(--cols),minmax(0,1fr))] sm:gap-2" style={{ "--cols": days.length } as React.CSSProperties}>
        {/* hour gutter */}
        <div className="relative" style={{ height: y(G1) }}>
          {HOURS.map((h) => (
            <span key={h} className="num absolute right-1 -translate-y-1/2 text-[10px] text-subtle sm:right-2 sm:text-[11px]" style={{ top: y(h * 60) }}>
              {String(h).padStart(2, "0")}
              <span className="hidden sm:inline">:00</span>
            </span>
          ))}
          {clock && clock.min > G0 && clock.min < G1 && (
            <span className="num absolute right-0 z-10 -translate-y-1/2 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#38BDF8)] px-1 py-px text-[9px] font-bold text-white sm:px-1.5 sm:text-[10px]" style={{ top: y(clock.min) }}>
              {fmt(clock.min)}
            </span>
          )}
        </div>

        {days.map((d, di) => {
          const list = off?.[d] ? [] : sessions.filter((s) => s.day === d)
          const lanes = layoutLanes(list)
          const today = clock?.day === d
          const rest = d === 4 ? [11 * 60 + 30, 13 * 60] : [12 * 60, 13 * 60]
          return (
            <div
              key={d}
              role="group"
              aria-label={`${DAYS[d]}${dates ? ` ${dates[d].getDate()}` : ""}, ${off?.[d] ? "libur" : list.length ? countLabel(list) : "kosong"}`}
              onMouseMove={(e) => {
                if (e.target !== e.currentTarget) return
                const min = slotAt(e)
                setGhost((g) => (g?.day === d && g.min === min ? g : { day: d, min }))
              }}
              onMouseLeave={() => setGhost(null)}
              onClick={(e) => e.target === e.currentTarget && onSlot(d, slotAt(e))}
              className={cn("relative cursor-copy rounded-md", today ? "bg-brand/[0.06] dark:bg-glow/[0.05]" : "bg-muted/45")}
              style={{ height: y(G1) }}
            >
              {/* hour lines */}
              {HOURS.slice(1, -1).map((h) => (
                <span key={h} aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-dashed border-line" style={{ top: y(h * 60) }} />
              ))}
              {/* outside the masa perkuliahan: libur — kuliah hidden, deadlines & adding still work */}
              {off?.[d] && (
                <span aria-hidden className="pointer-events-none absolute inset-0 rounded-md bg-[repeating-linear-gradient(135deg,color-mix(in_oklab,var(--mk-amber)_9%,transparent)_0_2px,transparent_2px_10px)]">
                  <span className="absolute top-2 left-1/2 -translate-x-1/2 rounded-pill bg-[var(--bg-surface-solid)] px-1.5 text-[9px] font-semibold text-mk-amber">Libur</span>
                </span>
              )}
              {/* evening band (only once the grid extends past 18:00) */}
              {G1 > GRID_END && (
                <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 rounded-b-md bg-[linear-gradient(180deg,transparent,color-mix(in_oklab,var(--mk-indigo)_9%,transparent))]" style={{ top: y(GRID_END) }}>
                  {di === 0 && <span className="absolute top-1 left-1/2 hidden -translate-x-1/2 rounded-pill bg-[var(--bg-surface-solid)] px-1.5 text-[9px] font-semibold text-subtle sm:inline">Malam</span>}
                </span>
              )}
              {/* break band (weekdays only) */}
              {d < 5 && (
              <span
                aria-hidden
                className="pointer-events-none absolute inset-x-0 flex items-center justify-center bg-[repeating-linear-gradient(135deg,var(--border-glass)_0_1px,transparent_1px_7px)]"
                style={{ top: y(rest[0]), height: `calc(var(--hh) * ${(rest[1] - rest[0]) / 60})` }}
              >
                {di === 0 && <span className="hidden rounded-pill bg-[var(--bg-surface-solid)] px-1.5 text-[9px] font-semibold text-subtle sm:inline">Istirahat</span>}
                {d === 4 && <span className="hidden rounded-pill bg-[var(--bg-surface-solid)] px-1.5 text-[9px] font-semibold text-subtle sm:inline">Jumatan</span>}
              </span>
              )}

              {/* hover ghost → add */}
              <AnimatePresence>
                {ghost?.day === d && (
                  <motion.span
                    key="ghost"
                    aria-hidden
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1, top: y(ghost.min) }}
                    exit={{ opacity: 0 }}
                    transition={{ type: "spring", stiffness: 500, damping: 40 }}
                    className="pointer-events-none absolute inset-x-1 hidden items-start gap-1 rounded-[8px] border border-dashed border-brand/50 bg-brand/[0.07] p-1.5 text-[10px] font-semibold text-brand md:flex dark:border-glow/50 dark:text-glow"
                    style={{ height: "var(--hh)" }}
                  >
                    <Plus className="size-3" />
                    <span className="num">{fmt(ghost.min)}</span>
                  </motion.span>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {list.map((s, i) => {
                  const { lane, lanes: n } = lanes.get(s.id) ?? { lane: 0, lanes: 1 }
                  const st = statusOf(s, clock)
                  const on = match(s)
                  const clash = conflicts.has(s.id)
                  const color = ofSession(s).color
                  const short = s.end - s.start < 60
                  return (
                    <motion.button
                      key={s.id}
                      layout
                      onClick={() => onSelect(s)}
                      onMouseEnter={() => setGhost(null)}
                      initial={{ opacity: 0, scaleY: 0.6, filter: "blur(6px) saturate(1)" }}
                      animate={{ opacity: on ? (st === "past" ? 0.62 : 1) : 0.22, scaleY: 1, filter: on ? "blur(0px) saturate(1)" : "blur(0px) saturate(0.2)" }}
                      exit={{ opacity: 0, scale: 0.85, filter: "blur(6px) saturate(1)" }}
                      whileHover={{ y: -2, zIndex: 20 }}
                      whileTap={{ scale: 0.97 }}
                      transition={{ duration: 0.55, delay: 0.04 * di + 0.03 * i, ease: EASE, layout: { type: "spring", stiffness: 380, damping: 34 } }}
                      aria-label={`${ofSession(s).name}, ${s.type}, ${DAYS[s.day]} ${fmtRange(s)}, ${s.room}${clash ? ", bentrok" : ""}`}
                      tabIndex={on ? 0 : -1}
                      className={cn(
                        "group absolute z-[1] flex origin-top flex-col overflow-hidden rounded-[8px] px-1.5 py-1 text-left shadow-[0_6px_16px_-10px_rgba(29,78,216,0.5)] transition-shadow hover:shadow-[0_14px_30px_-12px_rgba(29,78,216,0.6)] sm:px-2 sm:py-1.5",
                        clash && "ring-2 ring-mk-rose/70 ring-offset-1 ring-offset-[var(--bg-surface-solid)]",
                        st === "live" && on && "ring-2 ring-glow ring-offset-1 ring-offset-[var(--bg-surface-solid)]",
                        s.fresh && "animate-pulse"
                      )}
                      style={{
                        top: `calc(${y(s.start)} + 1px)`,
                        height: `calc(var(--hh) * ${(s.end - s.start) / 60} - 2px)`,
                        left: `calc(${(lane / n) * 100}% + 2px)`,
                        width: `calc(${100 / n}% - 4px)`,
                        background: `color-mix(in oklab, ${color} 17%, var(--bg-surface-solid))`,
                        borderLeft: `3px solid ${color}`,
                      }}
                    >
                      <span className="flex items-center gap-1">
                        <span className="truncate text-[10px] leading-tight font-bold text-strong sm:text-[12px]">{ofSession(s).short}</span>
                        {clash && <AlertTriangle className="size-3 shrink-0 text-mk-rose" />}
                        {st === "live" && on && <span className="ml-auto size-1.5 shrink-0 animate-pulse rounded-full bg-mk-rose" />}
                      </span>
                      {!short && <span className="num mt-0.5 truncate text-[9px] text-body sm:text-[11px]">{fmtRange(s)}</span>}
                      {!short && (
                        <span className="mt-auto hidden truncate text-[10px] text-subtle sm:block">
                          {s.type !== "Kuliah" && <b className="font-semibold" style={{ color: `color-mix(in oklab, ${color} 75%, var(--text-strong))` }}>{s.type} · </b>}
                          {s.room}
                        </span>
                      )}
                    </motion.button>
                  )
                })}
              </AnimatePresence>

              {/* tugas deadlines inside the grid hours */}
              {dues
                .filter((x) => x.day === d && inGrid(x))
                .map((x, k) => {
                  const c = dueColor(x.task)
                  const done = isDone(x.task)
                  return (
                    <motion.button
                      key={x.task.id}
                      type="button"
                      onClick={() => onTask?.(x.task)}
                      onMouseEnter={() => setGhost(null)}
                      initial={{ opacity: 0, x: 10 }}
                      animate={{ opacity: done ? 0.6 : 1, x: 0 }}
                      whileHover={{ scale: 1.04 }}
                      transition={{ delay: 0.35 + k * 0.06, duration: 0.45, ease: EASE }}
                      title={`Deadline: ${x.task.title} · ${fmt(x.min)}`}
                      aria-label={`Deadline tugas ${x.task.title}, ${DAYS[d]} ${fmt(x.min)}${done ? ", selesai" : ""}`}
                      className="absolute inset-x-0 z-20 flex -translate-y-1/2 items-center gap-0.5"
                      style={{ top: y(x.min) }}
                    >
                      <span aria-hidden className="h-0.5 min-w-1 flex-1 rounded-full" style={{ background: `repeating-linear-gradient(90deg, ${c} 0 5px, transparent 5px 9px)` }} />
                      <span className="flex max-w-[92%] items-center gap-1 rounded-pill px-1.5 py-0.5 text-[10px] font-bold text-white shadow-[0_6px_14px_-6px_rgba(4,7,17,0.6)]" style={{ background: c }}>
                        {done ? <Check className="size-3 shrink-0" /> : <Flag className="size-3 shrink-0" />}
                        <span className={cn("hidden truncate sm:inline", done && "line-through")}>{x.task.title}</span>
                        <span className="num hidden shrink-0 opacity-85 lg:inline">{fmt(x.min)}</span>
                      </span>
                    </motion.button>
                  )
                })}

              {/* now line (faint on other days, bright on today) */}
              {!today && clock && clock.min > G0 && clock.min < G1 && (
                <span aria-hidden className="pointer-events-none absolute inset-x-0 z-30 border-t border-dashed border-glow/35" style={{ top: y(clock.min) }} />
              )}
              {today && clock && clock.min > G0 && clock.min < G1 && (
                <motion.span layout aria-hidden className="pointer-events-none absolute -inset-x-0.5 z-30 h-0.5 -translate-y-px bg-[linear-gradient(90deg,#38BDF8,#60A5FA)] shadow-[0_0_12px_rgba(56,189,248,0.95)]" style={{ top: y(clock.min) }}>
                  <span className="absolute -top-[3px] -left-1 size-2 rounded-full bg-glow shadow-[0_0_0_3px_color-mix(in_oklab,var(--brand-glow)_30%,transparent)]" />
                </motion.span>
              )}
            </div>
          )
        })}
      </div>
      {/* after 23:00 — waktunya istirahat (+ deadlines that fall at night) */}
      <div className="mt-2 grid grid-cols-[34px_repeat(var(--cols),minmax(0,1fr))] gap-1 sm:grid-cols-[48px_repeat(var(--cols),minmax(0,1fr))] sm:gap-2" style={{ "--cols": days.length } as React.CSSProperties}>
        <span />
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: EASE, delay: 0.3 }}
          className="relative flex items-center gap-2.5 overflow-hidden rounded-md px-3 py-2.5"
          style={{ gridColumn: "2 / -1", background: "linear-gradient(100deg, color-mix(in oklab, var(--mk-indigo) 16%, transparent), color-mix(in oklab, var(--mk-violet) 8%, transparent) 60%, transparent)" }}
        >
          <motion.span animate={{ rotate: [0, -12, 0] }} transition={{ repeat: Infinity, duration: 5, ease: "easeInOut" }} className="grid size-7 shrink-0 place-items-center rounded-pill bg-mk-indigo/15 text-mk-indigo dark:text-glow">
            <MoonStar className="size-3.5" />
          </motion.span>
          <span className="min-w-0">
            <span className="block text-xs font-bold text-strong">Waktunya istirahat</span>
            <span className="block text-[11px] text-subtle">
              Lewat {fmt(G1)} — tidur cukup bikin besok lebih fokus.
            </span>
          </span>
        </motion.div>
        {late.length > 0 && (
          <>
            <span />
            {days.map((d) => (
              <div key={d} className="flex min-w-0 flex-col gap-1">
                {late
                  .filter((x) => x.day === d)
                  .map((x) => {
                    const c = dueColor(x.task)
                    const done = isDone(x.task)
                    return (
                      <motion.button
                        key={x.task.id}
                        type="button"
                        onClick={() => onTask?.(x.task)}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: done ? 0.6 : 1, y: 0 }}
                        whileHover={{ y: -2 }}
                        whileTap={{ scale: 0.96 }}
                        transition={{ duration: 0.4, ease: EASE, delay: 0.4 }}
                        title={`Deadline: ${x.task.title} · ${fmt(x.min)}`}
                        aria-label={`Deadline tugas ${x.task.title}, ${DAYS[d]} ${fmt(x.min)}${done ? ", selesai" : ""}`}
                        className="flex min-w-0 items-center gap-1 rounded-md border px-1.5 py-1 text-left text-[10px] font-semibold text-strong"
                        style={{ borderColor: `color-mix(in oklab, ${c} 45%, transparent)`, background: `color-mix(in oklab, ${c} 12%, var(--bg-surface-solid))` }}
                      >
                        {done ? <Check className="size-3 shrink-0" style={{ color: c }} /> : <Flag className="size-3 shrink-0" style={{ color: c }} />}
                        <span className={cn("hidden min-w-0 flex-1 truncate sm:inline", done && "line-through")}>{x.task.title}</span>
                        <span className="num shrink-0 text-[9px] text-subtle">{fmt(x.min)}</span>
                      </motion.button>
                    )
                  })}
              </div>
            ))}
          </>
        )}
      </div>

      <p className="mt-3 hidden items-center gap-1.5 text-[11px] text-subtle md:flex">
        <Plus className="size-3" /> Klik slot kosong untuk menambah jadwal di jam itu.
        {dues.length > 0 && (
          <>
            <Flag className="ml-3 size-3 text-mk-rose" /> = deadline tugas minggu ini (klik untuk membuka).
          </>
        )}
      </p>
    </div>
  )
}
