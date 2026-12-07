"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, motion } from "motion/react"
import { AlertTriangle, BookOpen, CalendarX2, FileText, ListChecks, Search, Trash2, X } from "lucide-react"
import { useBackend } from "@/components/shared/backend"
import { UNKNOWN_COURSE, useCourses, type Course } from "@/components/shared/courses"
import { EASE } from "@/components/shared/primitives"
import { useToast } from "@/components/shared/toast"
import { useFocusTrap } from "@/hooks/use-focus-trap"
import { api } from "@/lib/api"
import { cn } from "@/lib/utils"
import { useTasks } from "@/features/tasks/use-tasks"

type Usage = { tasks: number; files: number; sessions: number }
const ZERO: Usage = { tasks: 0, files: 0, sessions: 0 }

/** how many tugas / files / jadwal point at each matkul (files & jadwal fetched once; tugas are already loaded) */
function useUsage() {
  const online = useBackend()
  const { tasks } = useTasks()
  const [rows, setRows] = useState<{ files: { subject: string }[]; sessions: { subject: string | null }[] } | null>(null)
  useEffect(() => {
    if (!online) return
    let off = false
    Promise.all([api<{ subject: string }[]>("/api/files"), api<{ subject: string | null }[]>("/api/sessions")])
      .then(([files, sessions]) => !off && setRows({ files, sessions }))
      .catch(() => {})
    return () => {
      off = true
    }
  }, [online])
  return useMemo(() => {
    const m = new Map<string, Usage>()
    const bump = (key: string | null | undefined, k: keyof Usage) => {
      if (!key) return
      const u = m.get(key) ?? { ...ZERO }
      u[k] += 1
      m.set(key, u)
    }
    tasks.forEach((t) => bump(t.subject, "tasks"))
    rows?.files.forEach((f) => bump(f.subject, "files"))
    rows?.sessions.forEach((s) => bump(s.subject, "sessions"))
    const of = (key: string) => m.get(key) ?? ZERO
    const forget = (keys: string[]) =>
      setRows((r) => (r ? { files: r.files, sessions: r.sessions.filter((s) => !s.subject || !keys.includes(s.subject)) } : r))
    return { of, forget }
  }, [tasks, rows])
}

const plural = (n: number, w: string) => `${n} ${w}`

/** Pengaturan → Mata kuliah: compact searchable list (scrolls on its own when long) + hapus satu / hapus semua. */
export function CourseManager({ btn }: { btn: string }) {
  const { courses, removeCourse, removeAllCourses } = useCourses()
  const usage = useUsage()
  const toast = useToast()
  const [q, setQ] = useState("")
  // null = closed, "all" = hapus semua, else one course
  const [target, setTarget] = useState<Course | "all" | null>(null)

  const term = q.trim().toLowerCase()
  const shown = term ? courses.filter((c) => [c.name, c.fullName, c.code, c.lecturer].some((v) => v?.toLowerCase().includes(term))) : courses

  const confirm = () => {
    if (!target) return
    const keys = target === "all" ? courses.map((c) => c.key) : [target.key]
    if (target === "all") removeAllCourses()
    else removeCourse(target.key)
    usage.forget(keys)
    toast({
      tone: "success",
      title: target === "all" ? "Semua mata kuliah dihapus" : `“${target.name}” dihapus`,
      desc: `Tugas & file-nya tetap ada, ditandai “${UNKNOWN_COURSE}”.`,
    })
    setTarget(null)
    setQ("")
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1 basis-48">
          <span className="sr-only">Cari mata kuliah</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-subtle" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari nama, kode, atau dosen…"
            className="h-9 w-full rounded-pill border border-line bg-[var(--bg-surface-solid)] pr-3 pl-8.5 text-xs text-strong outline-none placeholder:text-subtle focus:border-brand"
          />
        </label>
        <span className="num text-xs text-subtle">
          {term ? `${shown.length} dari ` : ""}
          {courses.length} matkul
        </span>
        <button disabled={!courses.length} onClick={() => setTarget("all")} className={cn(btn, "text-mk-rose hover:border-mk-rose/50 hover:bg-mk-rose/10")}>
          <Trash2 className="size-3.5" /> Hapus semua
        </button>
      </div>

      {courses.length === 0 ? (
        <div className="mt-4 grid place-items-center rounded-lg border border-dashed border-line px-4 py-8 text-center">
          <BookOpen className="size-6 text-subtle" />
          <p className="mt-2 text-sm font-semibold text-strong">Belum ada mata kuliah</p>
          <p className="mt-0.5 text-xs text-subtle">Tambahkan lewat “+ Matkul baru” di Jadwal, Tugas, atau My File.</p>
        </div>
      ) : (
        // fixed-height scroller: a long list never pushes the rest of Pengaturan down
        <ul className="mt-3 grid max-h-[22rem] grid-cols-1 gap-1.5 overflow-y-auto overscroll-contain pr-1 sm:grid-cols-2" aria-label="Daftar mata kuliah">
          <AnimatePresence initial={false}>
            {shown.map((c) => {
              const u = usage.of(c.key)
              return (
                <motion.li
                  key={c.key}
                  layout
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.18 } }}
                  transition={{ duration: 0.25, ease: EASE }}
                  className="group flex min-w-0 items-center gap-2.5 rounded-md border border-line bg-[var(--bg-surface-solid)] py-2 pr-1.5 pl-3"
                >
                  <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: c.color }} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-strong" title={c.fullName ?? c.name}>
                      {c.name}
                    </p>
                    <p className="num truncate text-[11px] text-subtle">
                      {[c.code, c.sks ? `${c.sks} SKS` : "", `${u.tasks} tugas`, `${u.files} file`].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <button
                    onClick={() => setTarget(c)}
                    aria-label={`Hapus mata kuliah ${c.name}`}
                    title="Hapus"
                    className="grid size-8 shrink-0 place-items-center rounded-md text-subtle transition-colors hover:bg-mk-rose/10 hover:text-mk-rose focus-visible:text-mk-rose"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </motion.li>
              )
            })}
          </AnimatePresence>
          {term && !shown.length && <li className="col-span-full py-6 text-center text-xs text-subtle">Tidak ada matkul yang cocok dengan “{q.trim()}”.</li>}
        </ul>
      )}

      <ConfirmDelete
        target={target}
        count={courses.length}
        usage={target === "all" ? courses.reduce((s, c) => sumUsage(s, usage.of(c.key)), ZERO) : target ? usage.of(target.key) : ZERO}
        onCancel={() => setTarget(null)}
        onConfirm={confirm}
      />
    </>
  )
}

const sumUsage = (a: Usage, b: Usage): Usage => ({ tasks: a.tasks + b.tasks, files: a.files + b.files, sessions: a.sessions + b.sessions })

function ConfirmDelete({ target, count, usage, onCancel, onConfirm }: { target: Course | "all" | null; count: number; usage: Usage; onCancel: () => void; onConfirm: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useFocusTrap(!!target, ref, onCancel)
  if (typeof document === "undefined") return null
  const all = target === "all"
  const name = all ? `semua mata kuliah (${count})` : target ? `“${target.name}”` : ""

  return createPortal(
    <AnimatePresence>
      {target && (
        <motion.div className="fixed inset-0 z-[90] grid place-items-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-[rgba(4,7,17,0.55)] backdrop-blur-sm" onClick={onCancel} aria-hidden />
          <motion.div
            ref={ref}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="del-course-title"
            aria-describedby="del-course-desc"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.3, ease: EASE }}
            className="surface relative w-full max-w-md rounded-xl p-5 shadow-[0_30px_80px_-30px_rgba(37,99,235,0.55)]"
          >
            <button onClick={onCancel} aria-label="Tutup" className="absolute top-3 right-3 grid size-8 place-items-center rounded-md text-subtle hover:bg-muted hover:text-strong">
              <X className="size-4" />
            </button>
            <span className="grid size-11 place-items-center rounded-lg bg-mk-rose/12 text-mk-rose">
              <AlertTriangle className="size-5" />
            </span>
            <h2 id="del-course-title" className="mt-3 pr-8 text-base font-bold text-strong">
              Hapus {name}?
            </h2>
            <div id="del-course-desc" className="mt-2 space-y-3 text-sm text-body">
              <p>
                Tugas dan file {all ? "dari mata kuliah tersebut" : "dengan mata kuliah ini"} <b className="text-strong">tidak ikut dihapus</b>. Semuanya akan ditandai sebagai{" "}
                <b className="text-strong">“{UNKNOWN_COURSE}”</b>.
              </p>
              <ul className="space-y-1.5 rounded-lg border border-line bg-muted/40 p-3 text-xs">
                <li className="flex items-center gap-2">
                  <ListChecks className="size-3.5 shrink-0 text-mk-emerald" /> {plural(usage.tasks, "tugas")} tetap tersimpan
                </li>
                <li className="flex items-center gap-2">
                  <FileText className="size-3.5 shrink-0 text-mk-emerald" /> {plural(usage.files, "file")} tetap tersimpan (juga di Google Drive)
                </li>
                <li className="flex items-center gap-2">
                  <CalendarX2 className="size-3.5 shrink-0 text-mk-rose" /> {plural(usage.sessions, "jadwal kuliah")} ikut dihapus (juga dari Google Calendar)
                </li>
              </ul>
              <p className="text-xs text-subtle">Mata kuliah yang dihapus tidak bisa dikembalikan, tapi kamu bisa menambahkannya lagi kapan saja.</p>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button data-autofocus onClick={onCancel} className="h-10 rounded-pill px-4 text-sm font-semibold text-body hover:bg-muted">
                Batal
              </button>
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={onConfirm}
                className="flex h-10 items-center gap-1.5 rounded-pill bg-mk-rose px-4 text-sm font-bold text-white shadow-[0_10px_24px_-12px_rgba(225,29,72,0.9)]"
              >
                <Trash2 className="size-4" /> {all ? "Hapus semua" : "Hapus"}
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  )
}
