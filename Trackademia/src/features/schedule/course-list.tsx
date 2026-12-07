"use client"

import { useState } from "react"
import Link from "next/link"
import { AnimatePresence, motion } from "motion/react"
import { AlertTriangle, CalendarHeart, ChevronRight, FolderOpen, MapPin, PencilLine, UserRound } from "lucide-react"
import { EASE, SpotlightCard, fadeUp, staggerParent } from "@/components/shared/primitives"
import { INITIAL_FILES } from "@/features/my-file/data"
import { cn } from "@/lib/utils"
import { TypeChip } from "./day-agenda"
import { courseLine, useSchedCatalog } from "./catalog"
import { CourseEditForm } from "./course-edit"
import { DAYS, fmtDuration, fmtEventDate, fmtRange, type Session } from "./data"

/** One card per mata kuliah: identity, weekly sessions, meeting progress, link to its files. */
export function CourseList({ sessions, conflicts, week, weeks, today, onSelect }: { sessions: Session[]; conflicts: Set<string>; week: number; weeks: number; today?: string | null; onSelect: (s: Session) => void }) {
  const SEMESTER_WEEKS = weeks
  const { courses } = useSchedCatalog()
  // matkul whose detail editor is open (pencil on its card)
  const [editing, setEditing] = useState<string | null>(null)
  const subjects = courses.filter((c) => sessions.some((s) => s.subject === c.key))
  const progress = Math.min(Math.max(week, 0), SEMESTER_WEEKS)

  // kegiatan happen once: upcoming first by date, past ones after (faded)
  const isPast = (s: Session) => !!today && !!s.date && s.date < today
  const events = sessions
    .filter((s) => !s.subject)
    .sort((a, b) => Number(isPast(a)) - Number(isPast(b)) || (a.date ?? "").localeCompare(b.date ?? "") * (isPast(a) ? -1 : 1) || a.start - b.start)

  if (!subjects.length && !events.length) return <p className="surface rounded-xl p-10 text-center text-sm text-body">Tidak ada mata kuliah yang cocok dengan filter.</p>

  return (
    <div className="space-y-8">
    {subjects.length > 0 && (
    <motion.div variants={staggerParent(0.06)} initial="hidden" animate="show" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {subjects.map((c) => {
        const k = c.key
        const color = c.color
        const list = sessions.filter((s) => s.subject === k).sort((a, b) => a.day - b.day || a.start - b.start)
        const weekly = list.reduce((a, s) => a + (s.end - s.start), 0)
        const files = INITIAL_FILES.filter((f) => f.subject === k).length
        return (
          <motion.div key={k} variants={fadeUp} layout>
            <SpotlightCard className="flex h-full flex-col p-5">
              <span aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ background: `linear-gradient(90deg, ${color}, color-mix(in oklab, ${color} 30%, transparent))` }} />
              <div className="relative z-10 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="num text-[11px] font-semibold text-subtle">
                    {courseLine(c) || "Matkul kustom"}
                  </p>
                  <h3 className="mt-1 text-lg leading-tight font-bold tracking-tight text-strong">{c.name}</h3>
                  {c.lecturer && (
                    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-body">
                      <UserRound className="size-3.5 text-subtle" /> {c.lecturer}
                    </p>
                  )}
                  {c.room && (
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-body">
                      <MapPin className="size-3.5 text-subtle" /> {c.room}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-start gap-1.5">
                  {c.sks > 0 && (
                  <span className="grid shrink-0 place-items-center rounded-md px-2.5 py-1.5 text-center" style={{ background: `color-mix(in oklab, ${color} 14%, transparent)` }}>
                    <span className="num text-lg leading-none font-bold" style={{ color: `color-mix(in oklab, ${color} 80%, var(--text-strong))` }}>
                      {c.sks}
                    </span>
                    <span className="text-[9px] font-bold text-subtle uppercase">SKS</span>
                  </span>
                  )}
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onClick={() => setEditing((e) => (e === k ? null : k))}
                    aria-expanded={editing === k}
                    aria-label={`Edit detail mata kuliah ${c.short}`}
                    title="Edit detail mata kuliah"
                    className={cn("grid size-8 place-items-center rounded-pill border transition-colors", editing === k ? "border-transparent text-white" : "border-line text-subtle hover:border-brand/40 hover:text-strong")}
                    style={editing === k ? { background: color } : undefined}
                  >
                    <PencilLine className="size-3.5" />
                  </motion.button>
                </div>
              </div>

              <AnimatePresence initial={false}>
                {editing === k && (
                  <motion.div key="edit" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.35, ease: EASE }} className="relative z-10 overflow-hidden">
                    <div className="pt-4">
                      <CourseEditForm courseKey={k} onDone={() => setEditing(null)} />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <ul className="relative z-10 mt-4 space-y-1.5">
                {list.map((s) => (
                  <li key={s.id}>
                    <button onClick={() => onSelect(s)} className="group flex w-full items-center gap-2.5 rounded-md border border-line bg-muted/60 px-2.5 py-2 text-left text-xs transition-colors hover:border-brand/30 hover:bg-brand-soft">
                      <span className="w-12 shrink-0 font-semibold text-strong">{DAYS[s.day].slice(0, 3)}</span>
                      <span className="num shrink-0 text-body">{fmtRange(s)}</span>
                      <TypeChip s={s} className="hidden sm:inline" />
                      {conflicts.has(s.id) && <AlertTriangle className="size-3.5 shrink-0 text-mk-rose" aria-label="Bentrok" />}
                      <ChevronRight className="ml-auto size-3.5 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5" />
                    </button>
                  </li>
                ))}
              </ul>

              <div className="relative z-10 mt-auto pt-5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-subtle">
                    Pertemuan <span className="num font-semibold text-strong">{progress}</span>/<span className="num">{SEMESTER_WEEKS}</span>
                  </span>
                  <span className="num text-subtle">{fmtDuration(weekly)}/minggu</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
                  <motion.div className="h-full rounded-full" style={{ background: color }} initial={{ width: 0 }} whileInView={{ width: `${(progress / SEMESTER_WEEKS) * 100}%` }} viewport={{ once: true }} transition={{ duration: 1.1, ease: EASE, delay: 0.2 }} />
                </div>
                <Link href="/my-file" className={cn("mt-4 flex items-center gap-2 text-xs font-semibold text-brand hover:underline dark:text-glow", !files && "pointer-events-none text-subtle")}>
                  <FolderOpen className="size-3.5" /> {files ? `${files} file materi di My File` : "Belum ada file"}
                </Link>
              </div>
            </SpotlightCard>
          </motion.div>
        )
      })}
    </motion.div>
    )}
    {events.length > 0 && <EventList events={events} conflicts={conflicts} isPast={isPast} onSelect={onSelect} />}
    </div>
  )
}

/** Kegiatan (bukan jadwal kuliah): one compact list under the matkul cards. */
function EventList({ events, conflicts, isPast, onSelect }: { events: Session[]; conflicts: Set<string>; isPast: (s: Session) => boolean; onSelect: (s: Session) => void }) {
  const { ofSession } = useSchedCatalog()
  const upcoming = events.filter((s) => !isPast(s)).length
  return (
    <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE, delay: 0.15 }} aria-label="Kegiatan lain">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-strong">
            <CalendarHeart className="size-4 text-mk-amber" /> Kegiatan lain
          </h3>
          <p className="text-xs text-subtle">Bukan jadwal kuliah — tidak dihitung ke SKS.</p>
        </div>
        <span className="num shrink-0 text-[11px] text-subtle">
          {upcoming} mendatang{events.length > upcoming ? ` · ${events.length - upcoming} sudah lewat` : ""}
        </span>
      </div>
      <motion.ul variants={staggerParent(0.05)} initial="hidden" animate="show" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {events.map((s) => {
          const c = ofSession(s)
          const past = isPast(s)
          return (
            <motion.li key={s.id} variants={fadeUp} layout className={cn(past && "opacity-55")}>
              <button onClick={() => onSelect(s)} className="surface group relative flex w-full items-center gap-3 overflow-hidden rounded-lg border border-line p-3 text-left transition-colors hover:border-brand/30">
                <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ background: c.color }} />
                <span className="grid size-9 shrink-0 place-items-center rounded-md" style={{ background: `color-mix(in oklab, ${c.color} 14%, transparent)`, color: c.color }}>
                  <CalendarHeart className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-strong">{c.name}</span>
                  <span className="num block truncate text-[11px] text-subtle">
                    {s.date ? fmtEventDate(s.date) : `Tiap ${DAYS[s.day]}`} · {fmtRange(s)} · {s.room}
                  </span>
                </span>
                {conflicts.has(s.id) && <AlertTriangle className="size-3.5 shrink-0 text-mk-rose" aria-label="Bentrok" />}
                <ChevronRight className="size-3.5 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5" />
              </button>
            </motion.li>
          )
        })}
      </motion.ul>
    </motion.section>
  )
}
