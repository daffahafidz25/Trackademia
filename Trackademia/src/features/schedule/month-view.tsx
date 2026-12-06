"use client"

import { motion } from "motion/react"
import { Check, Flag, GraduationCap, PartyPopper } from "lucide-react"
import { EASE } from "@/components/shared/primitives"
import { useCourses } from "@/components/shared/courses"
import { cn } from "@/lib/utils"
import { isDone, type Task } from "@/features/tasks/data"
import { useSchedCatalog } from "./catalog"
import { DAYS, DAYS_SHORT, WEEK, addDays, dayIndexOf, fmt, isoDay, mondayOf, sameDay, type Session } from "./data"

type Props = {
  /** any date in the month to show */
  month: Date
  sessions: Session[]
  match: (s: Session) => boolean
  tasks: Task[]
  today: Date | null
  semester: { start: Date; end: Date; contains: (d: Date) => boolean }
  /** open that date in the Hari view */
  onDay: (d: Date) => void
  onTask: (t: Task) => void
}

/** Month calendar (Senin–Minggu): kuliah & kegiatan of each date inside the masa perkuliahan + tugas deadlines. */
export function MonthView({ month, sessions, match, tasks, today, semester, onDay, onTask }: Props) {
  const { ofSession } = useSchedCatalog()
  const { courseOf } = useCourses()
  const first = new Date(month.getFullYear(), month.getMonth(), 1)
  const start = mondayOf(first)
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0)
  const rows = Math.ceil((dayIndexOf(first) + last.getDate()) / 7)
  const cells = Array.from({ length: rows * 7 }, (_, i) => addDays(start, i))
  const dueColor = (t: Task) => (isDone(t) ? "var(--mk-emerald)" : t.subject ? courseOf(t.subject).color : "var(--mk-rose)")

  return (
    <div className="surface overflow-hidden rounded-xl p-2 sm:p-4">
      <div className="grid grid-cols-7 gap-1 pb-2 sm:gap-2">
        {WEEK.map((d) => (
          <span key={d} className={cn("text-center text-[11px] font-semibold", d >= 5 ? "text-mk-rose/80" : "text-subtle")}>
            <span className="sm:hidden">{DAYS_SHORT[d]}</span>
            <span className="hidden sm:inline">{DAYS[d]}</span>
          </span>
        ))}
      </div>

      <motion.div key={`${first.getFullYear()}-${first.getMonth()}`} initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.012 } } }} className="grid grid-cols-7 gap-1 sm:gap-2">
        {cells.map((date) => {
          const inMonth = date.getMonth() === first.getMonth()
          const isToday = !!today && sameDay(date, today)
          const kuliah = semester.contains(date)
          const day = dayIndexOf(date)
          const iso = isoDay(date)
          // a kuliah repeats every week inside the masa perkuliahan; a kegiatan shows only on its own date
          const list = sessions.filter((s) => (s.date ? s.date === iso : kuliah && s.day === day)).sort((a, b) => a.start - b.start)
          const dues = tasks.filter((t) => sameDay(new Date(t.deadline), date)).sort((a, b) => a.deadline - b.deadline)
          const isStart = sameDay(date, semester.start)
          const isEnd = sameDay(date, semester.end)
          const label = `${DAYS[day]} ${date.getDate()}: ${list.length ? `${list.length} jadwal` : kuliah ? "tidak ada jadwal" : "di luar masa kuliah"}${dues.length ? `, ${dues.length} deadline` : ""}`
          return (
            <motion.div
              key={date.getTime()}
              variants={{ hidden: { opacity: 0, y: 10, scale: 0.97 }, show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.4, ease: EASE } } }}
              className={cn(
                "group relative flex min-h-[76px] flex-col gap-1 overflow-hidden rounded-md border p-1 transition-colors sm:min-h-[118px] sm:p-1.5",
                inMonth ? "border-line bg-[var(--bg-surface-solid)]" : "border-transparent bg-muted/40 opacity-55",
                isToday && "border-brand ring-1 ring-brand/40 dark:border-glow dark:ring-glow/40",
                !kuliah && inMonth && "bg-[repeating-linear-gradient(135deg,color-mix(in_oklab,var(--mk-amber)_5%,transparent)_0_2px,transparent_2px_10px)]"
              )}
            >
              {/* the whole cell opens the day; chips above it stay clickable */}
              <button type="button" onClick={() => onDay(date)} aria-label={`Buka ${label}`} className="absolute inset-0 z-0 rounded-md transition-colors hover:bg-brand/[0.05] dark:hover:bg-glow/[0.05]" />

              <div className="pointer-events-none relative z-[1] flex items-center gap-1">
                <span
                  className={cn(
                    "num grid size-6 shrink-0 place-items-center rounded-pill text-[11px] font-bold sm:text-xs",
                    isToday ? "bg-[linear-gradient(135deg,#1D4ED8,#38BDF8)] text-white shadow-[0_6px_14px_-6px_rgba(37,99,235,0.9)]" : day >= 5 ? "text-mk-rose/85" : "text-strong"
                  )}
                >
                  {date.getDate()}
                </span>
                {(isStart || isEnd) && (
                  <span className="hidden min-w-0 items-center gap-1 truncate rounded-pill bg-mk-emerald/14 px-1.5 py-0.5 text-[9px] font-bold text-mk-emerald sm:flex">
                    {isStart ? <GraduationCap className="size-3 shrink-0" /> : <PartyPopper className="size-3 shrink-0" />}
                    <span className="truncate">{isStart ? "Mulai kuliah" : "Akhir kuliah"}</span>
                  </span>
                )}
              </div>

              {/* kuliah & kegiatan: pills on desktop, dots on phones */}
              <div className="pointer-events-none relative z-[1] hidden flex-col gap-0.5 sm:flex">
                {list.slice(0, 3).map((s) => {
                  const c = ofSession(s)
                  return (
                    <span key={s.id} className={cn("flex min-w-0 items-center gap-1 rounded-[5px] px-1 py-px text-[10px] leading-tight", !match(s) && "opacity-30")} style={{ background: `color-mix(in oklab, ${c.color} 14%, transparent)` }}>
                      <span className="h-2.5 w-0.5 shrink-0 rounded-full" style={{ background: c.color }} />
                      <span className="num shrink-0 text-subtle">{fmt(s.start)}</span>
                      <span className="truncate font-semibold text-strong">{c.short}</span>
                    </span>
                  )
                })}
                {list.length > 3 && <span className="px-1 text-[10px] font-semibold text-subtle">+{list.length - 3} lainnya</span>}
              </div>
              {list.length > 0 && (
                <span className="pointer-events-none relative z-[1] flex flex-wrap gap-0.5 sm:hidden">
                  {list.slice(0, 4).map((s) => (
                    <span key={s.id} className={cn("size-1.5 rounded-full", !match(s) && "opacity-30")} style={{ background: ofSession(s).color }} />
                  ))}
                </span>
              )}

              {/* deadlines */}
              {dues.length > 0 && (
                <div className="relative z-[2] mt-auto flex flex-col gap-0.5">
                  {dues.slice(0, 2).map((t) => {
                    const c = dueColor(t)
                    const done = isDone(t)
                    return (
                      <motion.button
                        key={t.id}
                        type="button"
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => onTask(t)}
                        title={`Deadline: ${t.title} · ${fmt(new Date(t.deadline).getHours() * 60 + new Date(t.deadline).getMinutes())}`}
                        aria-label={`Deadline tugas ${t.title}${done ? ", selesai" : ""}`}
                        className={cn("flex min-w-0 items-center gap-1 rounded-pill px-1 py-0.5 text-[9px] font-bold text-white sm:px-1.5 sm:text-[10px]", done && "opacity-60")}
                        style={{ background: c }}
                      >
                        {done ? <Check className="size-2.5 shrink-0 sm:size-3" /> : <Flag className="size-2.5 shrink-0 sm:size-3" />}
                        <span className={cn("hidden truncate sm:inline", done && "line-through")}>{t.title}</span>
                      </motion.button>
                    )
                  })}
                  {dues.length > 2 && <span className="pointer-events-none px-1 text-[9px] font-semibold text-subtle">+{dues.length - 2} deadline</span>}
                </div>
              )}
            </motion.div>
          )
        })}
      </motion.div>

      <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-subtle">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-0.5 rounded-full bg-brand dark:bg-glow" /> Kuliah & kegiatan
        </span>
        <span className="flex items-center gap-1.5">
          <Flag className="size-3 text-mk-rose" /> Deadline tugas
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-[3px] bg-[repeating-linear-gradient(135deg,color-mix(in_oklab,var(--mk-amber)_30%,transparent)_0_2px,transparent_2px_5px)]" /> Di luar masa kuliah
        </span>
        <span className="hidden md:inline">· Klik tanggal untuk membuka harinya.</span>
      </p>
    </div>
  )
}
