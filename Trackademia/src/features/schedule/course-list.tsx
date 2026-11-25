"use client"

import Link from "next/link"
import { motion } from "motion/react"
import { AlertTriangle, ChevronRight, FolderOpen, UserRound } from "lucide-react"
import { EASE, SpotlightCard, fadeUp, staggerParent } from "@/components/shared/primitives"
import { INITIAL_FILES } from "@/features/my-file/data"
import { cn } from "@/lib/utils"
import { TypeChip } from "./day-agenda"
import { courseLine, useSchedCatalog } from "./catalog"
import { DAYS, SEMESTER_WEEKS, fmtDuration, fmtRange, type Session } from "./data"

/** One card per mata kuliah: identity, weekly sessions, meeting progress, link to its files. */
export function CourseList({ sessions, conflicts, week, onSelect }: { sessions: Session[]; conflicts: Set<string>; week: number; onSelect: (s: Session) => void }) {
  const { courses } = useSchedCatalog()
  const subjects = courses.filter((c) => sessions.some((s) => s.subject === c.key))
  const progress = Math.min(Math.max(week, 0), SEMESTER_WEEKS)

  if (!subjects.length) return <p className="surface rounded-xl p-10 text-center text-sm text-body">Tidak ada mata kuliah yang cocok dengan filter.</p>

  return (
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
                </div>
                {c.sks > 0 && (
                <span className="grid shrink-0 place-items-center rounded-md px-2.5 py-1.5 text-center" style={{ background: `color-mix(in oklab, ${color} 14%, transparent)` }}>
                  <span className="num text-lg leading-none font-bold" style={{ color: `color-mix(in oklab, ${color} 80%, var(--text-strong))` }}>
                    {c.sks}
                  </span>
                  <span className="text-[9px] font-bold text-subtle uppercase">SKS</span>
                </span>
                )}
              </div>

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
  )
}
