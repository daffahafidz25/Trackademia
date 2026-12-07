"use client"

import { useEffect, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { BellRing, ClipboardList, Paperclip, Plus } from "lucide-react"
import { Topbar } from "@/components/layout/app-shell"
import { UNKNOWN_COURSE, UNKNOWN_KEY, useCourses } from "@/components/shared/courses"
import { HeaderPrimary, HeaderSecondary, PageHeader } from "@/components/shared/page-header"
import { EASE, Reveal } from "@/components/shared/primitives"
import { useSemester } from "@/components/shared/user"
import { cn } from "@/lib/utils"
import { LEVELS, fmtDeadline, isDone, isLate, progress, timeLeft, type Task } from "./data"
import { LevelChip, ProgressBar } from "./task-drawer"
import { useTaskWorkspace } from "./workspace"

type Sort = "deadline" | "level" | "progress"

/** WBS: Lihat / kelola daftar tugas + filter (matkul, deadline, tingkat kesulitan). */
export function TasksPage() {
  const sem = useSemester()
  const { courses, courseOf } = useCourses()
  const ws = useTaskWorkspace()
  // /tugas?buka=<id> (from the global search) opens that task once the list is loaded
  const { loaded: wsLoaded, tasks: wsTasks, openTask } = ws
  useEffect(() => {
    if (!wsLoaded) return
    const url = new URL(window.location.href)
    const id = url.searchParams.get("buka")
    if (!id) return
    const t = wsTasks.find((x) => x.id === id)
    if (t) openTask(t)
    url.searchParams.delete("buka")
    window.history.replaceState(null, "", url.pathname + url.search)
  }, [wsLoaded, wsTasks, openTask])
  const { tasks, now } = ws
  const [subject, setSubject] = useState<string | "all">("all")
  const [level, setLevel] = useState<number | "all">("all")
  const [sort, setSort] = useState<Sort>("deadline")
  const [hideDone, setHideDone] = useState(false)

  const open = tasks.filter((t) => !isDone(t))
  const late = now ? tasks.filter((t) => isLate(t, now)).length : 0
  const list = tasks
    .filter((t) => (subject === "all" || (subject === UNKNOWN_KEY ? !!t.subject && !!courseOf(t.subject).unknown : t.subject === subject)) && (level === "all" || t.level === level) && !(hideDone && isDone(t)))
    .sort((a, b) => (sort === "deadline" ? a.deadline - b.deadline : sort === "level" ? b.level - a.level || a.deadline - b.deadline : progress(a) - progress(b)))
  const usedSubjects = courses.filter((c) => tasks.some((t) => t.subject === c.key))
  const hasUnknown = tasks.some((t) => t.subject && courseOf(t.subject).unknown)

  return (
    <>
      <Topbar crumbs={["Academic Tracker", sem.label, "Tugas"]} search="Cari…" />
      <PageHeader
        eyebrow={sem.eyebrow}
        title="Tugas"
        accent="satu per satu."
        subtitle={
          <span>
            <span className="num font-semibold text-strong">{open.length}</span> tugas aktif dari <span className="num">{tasks.length}</span>
            {late > 0 && (
              <span className="text-mk-rose">
                {" · "}
                <span className="num font-semibold">{late}</span> terlambat
              </span>
            )}
          </span>
        }
        actions={
          <>
            <HeaderSecondary onClick={ws.openReminders} aria-label="Atur pengingat">
              <BellRing className="size-4" /> <span className="hidden sm:inline">Atur pengingat</span>
            </HeaderSecondary>
            <HeaderPrimary onClick={() => ws.openTask()}>
              <Plus className="size-[18px] transition-transform duration-300 group-hover:rotate-90" /> Tambah<span className="hidden sm:inline"> tugas</span>
            </HeaderPrimary>
          </>
        }
      />

      <Reveal className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5" role="group" aria-label="Filter mata kuliah">
          <Chip on={subject === "all"} onClick={() => setSubject("all")}>
            Semua matkul
          </Chip>
          {usedSubjects.map((c) => (
            <Chip key={c.key} on={subject === c.key} color={c.color} onClick={() => setSubject(subject === c.key ? "all" : c.key)}>
              {c.name}
            </Chip>
          ))}
          {hasUnknown && (
            <Chip on={subject === UNKNOWN_KEY} color="var(--text-subtle)" onClick={() => setSubject(subject === UNKNOWN_KEY ? "all" : UNKNOWN_KEY)}>
              {UNKNOWN_COURSE}
            </Chip>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-pill border border-line bg-[var(--bg-surface-solid)] p-1" role="radiogroup" aria-label="Tingkat kesulitan">
            {(["all", 0, 1, 2] as const).map((l) => (
              <button
                key={l}
                role="radio"
                aria-checked={level === l}
                onClick={() => setLevel(l)}
                className={cn("relative rounded-pill px-3 py-1.5 text-xs font-semibold transition-colors", level === l ? "text-white" : "text-body hover:text-strong")}
              >
                {level === l && (
                  <motion.span
                    layoutId="task-level"
                    className="absolute inset-0 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)]"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                )}
                <span className="relative">{l === "all" ? "Semua" : LEVELS[l]}</span>
              </button>
            ))}
          </div>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            aria-label="Urutkan"
            className="h-10 rounded-pill border border-line bg-[var(--bg-surface-solid)] px-3 text-xs font-semibold text-strong outline-none focus:border-brand"
          >
            <option value="deadline">Deadline terdekat</option>
            <option value="level">Paling sulit</option>
            <option value="progress">Progres terendah</option>
          </select>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-body">
            <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} className="size-4 accent-[var(--brand-primary)]" />
            Sembunyikan selesai
          </label>
        </div>
      </Reveal>

      <Reveal delay={0.1} y={30}>
        {list.length === 0 ? (
          <div className="surface grid place-items-center rounded-xl px-6 py-16 text-center">
            <span className="grid size-14 place-items-center rounded-xl bg-brand-soft text-brand dark:text-glow">
              <ClipboardList className="size-7" />
            </span>
            <p className="mt-4 font-bold text-strong">{tasks.length ? "Tidak ada tugas yang cocok" : "Belum ada tugas"}</p>
            <p className="mt-1 max-w-sm text-sm text-subtle">
              {tasks.length ? "Ubah filter untuk melihat tugas lain." : "Tambahkan tugas pertamamu, pecah jadi sub-tugas, dan biarkan Trackademia mengingatkan deadline-nya."}
            </p>
            {!tasks.length && (
              <button onClick={() => ws.openTask()} className="mt-5 flex items-center gap-1.5 rounded-pill bg-brand px-4 py-2 text-sm font-semibold text-white">
                <Plus className="size-4" /> Tambah tugas
              </button>
            )}
          </div>
        ) : (
          <div className="surface overflow-hidden rounded-xl">
            <div className="hidden grid-cols-[minmax(0,1fr)_88px_150px_150px] gap-4 border-b border-line px-5 py-3 text-[11px] font-bold tracking-wider text-subtle uppercase lg:grid">
              <span>Tugas</span>
              <span>Kesulitan</span>
              <span>Deadline</span>
              <span>Progres</span>
            </div>
            <ul aria-label="Daftar tugas">
              <AnimatePresence initial={false}>
                {list.map((t, i) => (
                  <motion.li
                    key={t.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    transition={{
                      duration: 0.35,
                      delay: Math.min(i, 10) * 0.03,
                      ease: EASE,
                    }}
                  >
                    <TaskRow
                      task={t}
                      now={now}
                      color={t.subject ? courseOf(t.subject).color : "var(--text-muted)"}
                      subjectName={t.subject ? courseOf(t.subject).name : "Tanpa matkul"}
                      onOpen={() => ws.openTask(t)}
                    />
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </div>
        )}
      </Reveal>
      {ws.elements}
    </>
  )
}

function TaskRow({ task: t, now, color, subjectName, onOpen }: { task: Task; now: number; color: string; subjectName: string; onOpen: () => void }) {
  const p = progress(t)
  const left = now ? timeLeft(t.deadline, now) : null
  const late = !!left?.late && p < 100
  return (
    <button
      onClick={onOpen}
      className={cn(
        "group relative grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-b border-line py-3.5 pr-4 pl-5 text-left transition-colors last:border-b-0 hover:bg-muted/70 lg:grid-cols-[minmax(0,1fr)_88px_150px_150px]",
        late && "bg-mk-rose/[0.04]"
      )}
    >
      <span aria-hidden className="absolute inset-y-2 left-0 w-1 rounded-r-full" style={{ background: color }} />
      <span className="min-w-0">
        <span
          className="flex items-center gap-1.5 text-[11px] font-semibold"
          style={{
            color: `color-mix(in oklab, ${color} 75%, var(--text-strong))`,
          }}
        >
          <span className="size-1.5 rounded-full" style={{ background: color }} /> {subjectName}
        </span>
        <span className={cn("mt-0.5 block truncate text-sm font-semibold", p === 100 ? "text-subtle line-through" : "text-strong")}>{t.title}</span>
        {t.description && <span className="mt-0.5 block truncate text-xs text-subtle">{t.description.split("\n")[0]}</span>}
        {t.attachments.length > 0 && (
          <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-subtle">
            <Paperclip className="size-3" /> {t.attachments.length} lampiran
          </span>
        )}
      </span>
      <span className="hidden lg:block">
        <LevelChip level={t.level} />
      </span>
      <span className={cn("text-right text-xs lg:text-left", late ? "text-mk-rose" : "text-body")}>
        <span className="num block font-semibold">{fmtDeadline(t.deadline)}</span>
        <span className="text-[11px]">{p === 100 ? "Selesai" : (left?.label ?? "")}</span>
      </span>
      <span className="col-span-2 flex items-center gap-2 lg:col-span-1">
        <LevelChip level={t.level} className="lg:hidden" />
        <ProgressBar value={p} className="flex-1" />
        <span className="num w-9 text-right text-[11px] font-semibold text-body">{p}%</span>
      </span>
    </button>
  )
}

function Chip({ on, color, onClick, children }: { on: boolean; color?: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <motion.button
      whileTap={{ scale: 0.92 }}
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "flex h-8 items-center gap-1.5 rounded-pill border px-3 text-xs font-semibold whitespace-nowrap transition-colors",
        on ? "text-strong" : "border-line bg-[var(--bg-surface-solid)] text-body hover:text-strong"
      )}
      style={
        on
          ? {
              borderColor: color ?? "var(--brand-primary)",
              background: `color-mix(in oklab, ${color ?? "var(--brand-primary)"} 15%, var(--bg-surface-solid))`,
            }
          : undefined
      }
    >
      {color && <span className="size-1.5 rounded-full" style={{ background: color }} />}
      {children}
    </motion.button>
  )
}
