"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import {
  CalendarDays,
  CalendarHeart,
  CornerDownLeft,
  FileText,
  FolderOpen,
  LayoutDashboard,
  ListTodo,
  Loader2,
  Search,
  Settings,
  Sparkles,
  Timer,
  UserRound,
  type LucideIcon,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { api } from "@/lib/api"
import { cn } from "@/lib/utils"
import { useFocusTrap } from "@/hooks/use-focus-trap"
import { useBackend } from "@/components/shared/backend"
import { useCourses } from "@/components/shared/courses"

/** Fired by the topbar search / Ctrl+K. A page with its own search (Jadwal, My File) calls preventDefault() on it. */
export const COMMAND_EVENT = "trackademia:command"
const GLOBAL_EVENT = "trackademia:global-search"

/** Open the page's own search, or the global one when the page has none. */
export function openCommand() {
  const handled = !window.dispatchEvent(new Event(COMMAND_EVENT, { cancelable: true }))
  if (!handled) window.dispatchEvent(new Event(GLOBAL_EVENT))
}

const PAGES: { label: string; hint: string; href: string; icon: LucideIcon }[] = [
  { label: "Dashboard", hint: "Ringkasan hari ini", href: "/dashboard", icon: LayoutDashboard },
  { label: "Tugas", hint: "Daftar tugas & sub-tugas", href: "/tugas", icon: ListTodo },
  { label: "Jadwal Kuliah", hint: "Kalender kuliah & kegiatan", href: "/jadwal", icon: CalendarDays },
  { label: "My File", hint: "Arsip dokumen kuliah", href: "/my-file", icon: FolderOpen },
  { label: "Focus Timer", hint: "Sesi belajar fokus", href: "/focus", icon: Timer },
  { label: "Semester Wrapped", hint: "Rangkuman semester", href: "/wrapped", icon: Sparkles },
  { label: "Pengaturan", hint: "Tema, notifikasi, integrasi", href: "/pengaturan", icon: Settings },
  { label: "Profil", hint: "Data akun & angkatan", href: "/profil", icon: UserRound },
]
const DAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`

type ApiTask = { id: string; title: string; description?: string; subject: string | null; deadline: string; doneAt: string | null }
type ApiSession = { id: string; subject: string | null; title: string | null; type: string; day: number; start: number; end: number; room: string; date: string | null }
type ApiFile = { id: string; name: string; subject: string; type: string }
type Data = { tasks: ApiTask[]; sessions: ApiSession[]; files: ApiFile[] }

type Result = { id: string; group: string; title: string; sub: string; href: string; icon: LucideIcon; color?: string }

/** Ctrl+K search over pages, tugas, jadwal & file — for pages without a search of their own. */
export function GlobalSearch() {
  const router = useRouter()
  const online = useBackend()
  const { courseOf } = useCourses()
  const ref = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState("")
  const [idx, setIdx] = useState(0)
  const [data, setData] = useState<Data | null>(null)
  const loading = open && !!online && data === null

  const close = () => {
    setOpen(false)
    setQ("")
    setIdx(0)
  }
  useFocusTrap(open, ref, close)

  useEffect(() => {
    const show = () => {
      setData(null) // fetched fresh below
      setOpen(true)
    }
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && !e.shiftKey && !e.altKey) {
        e.preventDefault()
        openCommand()
      }
    }
    window.addEventListener(GLOBAL_EVENT, show)
    window.addEventListener("keydown", key)
    return () => {
      window.removeEventListener(GLOBAL_EVENT, show)
      window.removeEventListener("keydown", key)
    }
  }, [])

  // fresh data every time it opens (tugas / jadwal / file change on other pages)
  useEffect(() => {
    if (!open || !online) return
    let alive = true
    Promise.all([
      api<ApiTask[]>("/api/tasks").catch(() => []),
      api<ApiSession[]>("/api/sessions").catch(() => []),
      api<ApiFile[]>("/api/files").catch(() => []),
    ]).then(([tasks, sessions, files]) => {
      if (!alive) return
      setData({ tasks, sessions, files })
    })
    return () => {
      alive = false
    }
  }, [open, online])

  const results = useMemo<Result[]>(() => {
    const term = q.trim().toLowerCase()
    const has = (...xs: (string | null | undefined)[]) => !term || xs.some((x) => x?.toLowerCase().includes(term))
    const pages = PAGES.filter((p) => has(p.label, p.hint)).map<Result>((p) => ({ id: `page-${p.href}`, group: "Halaman", title: p.label, sub: p.hint, href: p.href, icon: p.icon }))
    if (!term) return pages
    const course = (key: string | null) => (key ? courseOf(key) : null)
    const tasks = (data?.tasks ?? [])
      .filter((t) => has(t.title, t.description, course(t.subject)?.name))
      .slice(0, 6)
      .map<Result>((t) => ({
        id: `task-${t.id}`,
        group: "Tugas",
        title: t.title,
        sub: [course(t.subject)?.name, t.doneAt ? "Selesai" : `Deadline ${new Date(t.deadline).toLocaleDateString("id-ID", { day: "numeric", month: "short" })}`].filter(Boolean).join(" · "),
        href: `/tugas?buka=${encodeURIComponent(t.id)}`,
        icon: ListTodo,
        color: course(t.subject)?.color,
      }))
    const sessions = (data?.sessions ?? [])
      .filter((s) => has(s.title, course(s.subject)?.name, s.room, s.type))
      .slice(0, 5)
      .map<Result>((s) => ({
        id: `session-${s.id}`,
        group: "Jadwal",
        title: s.subject ? `${course(s.subject)?.name} · ${s.type}` : (s.title ?? "Kegiatan"),
        sub: `${s.date ? new Date(`${s.date}T00:00`).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "short" }) : `Tiap ${DAYS[s.day]}`} · ${hhmm(s.start)}–${hhmm(s.end)} · ${s.room}`,
        href: "/jadwal",
        icon: s.subject ? CalendarDays : CalendarHeart,
        color: s.subject ? course(s.subject)?.color : undefined,
      }))
    const files = (data?.files ?? [])
      .filter((f) => has(f.name, f.type, course(f.subject)?.name))
      .slice(0, 5)
      .map<Result>((f) => ({ id: `file-${f.id}`, group: "File", title: f.name, sub: `${course(f.subject)?.name ?? ""} · ${f.type}`, href: `/my-file?file=${encodeURIComponent(f.id)}`, icon: FileText, color: course(f.subject)?.color }))
    return [...pages.slice(0, 3), ...tasks, ...sessions, ...files]
  }, [q, data, courseOf])

  const choose = (r: Result) => {
    close()
    router.push(r.href)
  }

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-start justify-center px-3 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Pencarian">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close} className="absolute inset-0 bg-[#040711]/55 backdrop-blur-sm" />
          <motion.div
            ref={ref}
            initial={{ opacity: 0, y: -20, scale: 0.96, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -10, scale: 0.97, filter: "blur(6px)" }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            className="surface relative w-full max-w-xl overflow-hidden rounded-xl"
          >
            <div className="flex items-center gap-3 border-b border-line px-4">
              {loading ? <Loader2 className="size-5 animate-spin text-subtle" /> : <Search className="size-5 text-subtle" />}
              <input
                data-autofocus
                value={q}
                onChange={(e) => {
                  setQ(e.target.value)
                  setIdx(0)
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault()
                    setIdx((i) => Math.min(i + 1, results.length - 1))
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault()
                    setIdx((i) => Math.max(i - 1, 0))
                  } else if (e.key === "Enter" && results[idx]) {
                    e.preventDefault()
                    choose(results[idx])
                  }
                }}
                placeholder="Cari tugas, jadwal, file, atau halaman…"
                aria-label="Kata kunci pencarian"
                aria-activedescendant={results[idx] ? `gs-${idx}` : undefined}
                className="h-14 min-w-0 flex-1 bg-transparent text-[15px] text-strong outline-none placeholder:text-subtle"
              />
              <kbd className="rounded-[6px] border border-line bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-body">Esc</kbd>
            </div>
            <ul role="listbox" className="max-h-[52vh] overflow-y-auto p-2">
              {results.length === 0 && <li className="px-3 py-10 text-center text-sm text-subtle">{loading ? "Mencari…" : `Tidak ada hasil untuk “${q}”.`}</li>}
              {results.map((r, i) => {
                const active = i === idx
                const header = i === 0 || results[i - 1].group !== r.group ? r.group : null
                const Icon = r.icon
                return (
                  <li key={r.id} id={`gs-${i}`} role="option" aria-selected={active}>
                    {header && <p className="px-3 pt-2 pb-1.5 text-[10px] font-bold tracking-[0.14em] text-subtle uppercase">{header}</p>}
                    <button onMouseMove={() => setIdx(i)} onClick={() => choose(r)} className={cn("relative flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left", active ? "text-strong" : "text-body")}>
                      {active && <motion.span layoutId="gs-active" className="absolute inset-0 rounded-md bg-brand-soft" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
                      <span
                        className="relative grid size-9 shrink-0 place-items-center rounded-md"
                        style={{ background: `color-mix(in oklab, ${r.color ?? "var(--brand-primary)"} 14%, transparent)`, color: r.color ?? "var(--brand-primary)" }}
                      >
                        <Icon className="size-4" />
                      </span>
                      <span className="relative min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{r.title}</span>
                        <span className="block truncate text-[11px] text-subtle">{r.sub}</span>
                      </span>
                      {active && <CornerDownLeft className="relative size-4 shrink-0 text-subtle" />}
                    </button>
                  </li>
                )
              })}
            </ul>
            <div className="flex items-center gap-4 border-t border-line px-4 py-2.5 text-[11px] text-subtle">
              <span>
                <kbd className="num">↑↓</kbd> navigasi
              </span>
              <span>
                <kbd className="num">↵</kbd> buka
              </span>
              <span className="ml-auto hidden sm:inline">{online === false ? "Mode demo: hanya halaman" : "Ketik untuk mencari tugas, jadwal & file"}</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
