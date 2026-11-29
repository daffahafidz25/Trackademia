"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { AnimatePresence, motion, useScroll, useTransform } from "motion/react"
import { AlertTriangle, BookOpen, CalendarCheck2, CalendarRange, ChevronLeft, ChevronRight, Clock3, Download, GraduationCap, Layers, ListOrdered, Plus, RefreshCw, Search, X, type LucideIcon } from "lucide-react"
import { ShaderAnimation } from "@/components/ui/shader-animation"
import { useTheme } from "@/components/shared/theme-provider"
import { EASE, Reveal, SpotlightCard, SplitReveal, fadeUp, staggerParent, useIntro } from "@/components/shared/primitives"
import { SchedCatalogProvider, useSchedCatalog } from "./catalog"
import { COMMAND_EVENT, Topbar } from "@/components/layout/app-shell"
import { useUser } from "@/components/shared/user"
import { useToast } from "@/components/shared/toast"
import { useRemoteList } from "@/components/shared/backend"
import { api } from "@/lib/api"
import { CountUp, Stat } from "@/components/shared/stat"
import { cn } from "@/lib/utils"
import { CourseList } from "./course-list"
import { DayAgenda } from "./day-agenda"
import { SessionDrawer } from "./session-drawer"
import { SessionForm, blankDraft, type Draft } from "./session-form"
import { UpNext } from "./up-next"
import { useNow } from "./use-now"
import { WeekGrid } from "./week-grid"
import {
  DAYS,
  DAYS_SHORT,
  GRID_END,
  INITIAL_SESSIONS,
  SEMESTER_LABEL,
  SEMESTER_WEEKS,
  addDays,
  buildICS,
  clockOf,
  conflictIds,
  dayIndexOf,
  fmt,
  fmtWeekRange,
  mondayOf,
  overlaps,
  semesterWeek,
  type DayIndex,
  type Session,
} from "./data"

type ApiSession = Omit<Session, "note" | "fresh"> & { note: string | null }
const fromApi = (r: ApiSession): Session => ({ ...r, note: r.note ?? undefined, reminder: r.reminder as Session["reminder"] })
const toApi = ({ subject, type, day, start, end, room, note, reminder, synced }: Session) => ({ subject, type, day, start, end, room, note: note ?? null, reminder, synced })

type View = "minggu" | "hari" | "matkul"
const VIEWS: { key: View; label: string; icon: LucideIcon }[] = [
  { key: "minggu", label: "Minggu", icon: CalendarRange },
  { key: "hari", label: "Hari", icon: ListOrdered },
  { key: "matkul", label: "Matkul", icon: BookOpen },
]

export function SchedulePage() {
  return (
    <SchedCatalogProvider>
      <Schedule />
    </SchedCatalogProvider>
  )
}

function Schedule() {
  const { user } = useUser()
  const { course, courses } = useSchedCatalog()
  const { ready } = useIntro()
  const { theme } = useTheme()
  const toast = useToast()
  const now = useNow()
  const { list: sessions, setList: setSessions, mutate } = useRemoteList<ApiSession, Session>("/api/sessions", INITIAL_SESSIONS, fromApi, { waitForServer: true })
  const [view, setView] = useState<View>("minggu")
  const [offset, setOffset] = useState(0)
  const [day, setDay] = useState<DayIndex>(0)
  const [subject, setSubject] = useState<string | "all">("all")
  const [q, setQ] = useState("")
  const [detailId, setDetailId] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [syncing, setSyncing] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const sectionRef = useRef<HTMLElement>(null)

  /* first client tick: open today's tab, and the compact day view on phones */
  useEffect(() => {
    const t = setTimeout(() => {
      const d = dayIndexOf(new Date())
      setDay((d > 5 ? 0 : d) as DayIndex)
      if (window.matchMedia("(max-width: 767px)").matches) setView("hari")
    }, 0)
    return () => clearTimeout(t)
  }, [])

  /* Ctrl/⌘+K + topbar search → focus the schedule search */
  useEffect(() => {
    const go = () => {
      sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
      setTimeout(() => searchRef.current?.focus({ preventScroll: true }), 350)
    }
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        go()
      }
    }
    window.addEventListener(COMMAND_EVENT, go)
    window.addEventListener("keydown", key)
    return () => {
      window.removeEventListener(COMMAND_EVENT, go)
      window.removeEventListener("keydown", key)
    }
  }, [])

  /* hero parallax */
  const heroRef = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ["start start", "end start"] })
  const heroY = useTransform(scrollYProgress, [0, 1], [0, 60])
  const heroO = useTransform(scrollYProgress, [0, 1], [1, 0.4])

  /* time */
  const clock = now ? clockOf(now) : null
  const monday = now ? addDays(mondayOf(now), offset * 7) : null
  const dates = monday ? [0, 1, 2, 3, 4, 5].map((i) => addDays(monday, i)) : null
  const week = monday ? semesterWeek(monday) : 0
  const weekClock = offset === 0 ? clock : null

  /* derived */
  const conflicts = useMemo(() => conflictIds(sessions), [sessions])
  const clashPairs = useMemo(() => {
    let n = 0
    sessions.forEach((a, i) => sessions.slice(i + 1).forEach((b) => overlaps(a, b) && n++))
    return n
  }, [sessions])
  const query = q.trim().toLowerCase()
  const match = (s: Session) => {
    if (subject !== "all" && s.subject !== subject) return false
    if (!query) return true
    const c = course(s.subject)
    return [c.name, course(s.subject).short, c.code, c.lecturer, s.room, s.type, DAYS[s.day]].some((v) => v.toLowerCase().includes(query))
  }
  const filtered = sessions.filter(match)
  const filtering = subject !== "all" || !!query
  const usedSubjects = courses.filter((c) => sessions.some((s) => s.subject === c.key)).map((c) => c.key)
  const detail = sessions.find((s) => s.id === detailId) ?? null

  const stats = useMemo(() => {
    const subs = Array.from(new Set(sessions.map((s) => s.subject)))
    const perDay = [0, 1, 2, 3, 4, 5].map((d) => sessions.filter((s) => s.day === d).reduce((a, s) => a + s.end - s.start, 0))
    const busiest = perDay.indexOf(Math.max(...perDay))
    return {
      subs,
      sks: subs.reduce((a, k) => a + course(k).sks, 0),
      count: sessions.length,
      byType: { kuliah: sessions.filter((s) => s.type === "Kuliah").length, lain: sessions.filter((s) => s.type !== "Kuliah").length },
      hours: perDay.reduce((a, b) => a + b, 0) / 60,
      perDay,
      busiest,
      synced: sessions.filter((s) => s.synced).length,
    }
  }, [sessions, course])

  /* actions */
  const pulseSync = (msg?: { title: string; desc: string }) => {
    setSyncing(true)
    setTimeout(() => {
      setSyncing(false)
      if (msg) toast({ tone: "sync", ...msg })
    }, 1100)
  }
  const openAdd = (p: Partial<Draft> = {}) => setDraft(blankDraft({ day: view === "hari" ? day : clock && clock.day <= 5 ? (clock.day as DayIndex) : 0, ...p }))
  const save = (d: Draft) => {
    const editing = !!d.id
    const id = d.id ?? `tmp-${Date.now()}`
    const s: Session = { ...d, id, fresh: !editing }
    const body = toApi(s)
    if (editing) mutate((l) => l.map((x) => (x.id === id ? s : x)), () => api(`/api/sessions/${id}`, { method: "PUT", json: body }))
    else
      mutate(
        (l) => [...l, s],
        () => api<ApiSession>("/api/sessions", { method: "POST", json: body }),
        (row) => setSessions((l) => l.map((x) => (x.id === id ? { ...fromApi(row), fresh: x.fresh } : x)))
      )
    setDraft(null)
    if (view === "hari") setDay(s.day)
    if (subject !== "all" && subject !== s.subject) setSubject("all")
    toast({ tone: "success", title: editing ? "Jadwal diperbarui" : "Jadwal ditambahkan", desc: `${course(s.subject).name} · ${DAYS[s.day]} ${fmt(s.start)}–${fmt(s.end)}` })
    if (s.synced) setTimeout(() => pulseSync({ title: "Google Calendar tersinkron", desc: `“${course(s.subject).name}” muncul berulang tiap ${DAYS[s.day]}.` }), 600)
    setTimeout(() => setSessions((l) => l.map((x) => (x.fresh ? { ...x, fresh: false } : x))), 3200)
  }
  const remove = (s: Session) => {
    setDetailId(null)
    mutate((l) => l.filter((x) => x.id !== s.id), () => api(`/api/sessions/${s.id}`, { method: "DELETE" }))
    toast({ tone: "info", title: "Jadwal dihapus", desc: `${course(s.subject).name} (${s.type}) ${DAYS[s.day]} ${fmt(s.start)}${s.synced ? " — juga dihapus dari Google Calendar." : "."}` })
  }
  const update = (id: string, patch: Partial<Session>) => {
    mutate((l) => l.map((x) => (x.id === id ? { ...x, ...patch } : x)), () => api(`/api/sessions/${id}`, { method: "PATCH", json: patch }))
    if (patch.synced !== undefined) {
      if (patch.synced) pulseSync({ title: "Disinkronkan ke Google Calendar", desc: "Acara berulang mingguan dibuat di kalendermu." })
      else toast({ tone: "info", title: "Dilepas dari Google Calendar", desc: "Jadwal tetap tersimpan di Trackademia." })
    }
    if (patch.reminder !== undefined) toast({ tone: "success", title: patch.reminder ? `Pengingat ${patch.reminder} menit sebelum kelas` : "Pengingat dimatikan", desc: patch.reminder ? "Notifikasi muncul di browser & Google Calendar." : "Kamu tidak akan diingatkan untuk kelas ini." })
  }
  const edit = (s: Session) => {
    setDetailId(null)
    setTimeout(() => setDraft({ ...s }), 260)
  }
  const exportIcs = () => {
    const blob = new Blob([buildICS(sessions, new Date(), course)], { type: "text/calendar;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = "jadwal-kuliah-trackademia.ics"
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    toast({ tone: "success", title: "jadwal-kuliah-trackademia.ics diunduh", desc: "Impor ke Google Calendar, Apple Calendar, atau Outlook." })
  }
  const focusGap = (gap: number, after: Session) => {
    const n = Math.max(1, Math.floor(gap / 30))
    toast({ tone: "info", title: "Sesi fokus dijadwalkan", desc: `${n}× Pomodoro 25 menit mulai ${fmt(after.end + 5)}, setelah ${course(after.subject).short}.` })
  }
  const showFirstClash = () => {
    const s = sessions.find((x) => conflicts.has(x.id))
    if (s) setDetailId(s.id)
  }

  const enter = (d: number) => ({
    initial: { opacity: 0, y: 24, filter: "blur(8px)" },
    animate: ready ? { opacity: 1, y: 0, filter: "blur(0px)" } : {},
    transition: { duration: 0.9, delay: d, ease: EASE },
  })

  return (
    <>
      <Topbar crumbs={["Academic Tracker", "Semester 3", "Jadwal Kuliah"]} search="Cari matkul, dosen, ruang…" />

      {/* ─────────── Hero ─────────── */}
      <motion.section ref={heroRef} {...enter(0.15)} className="relative isolate mb-6 overflow-hidden rounded-xl border border-line">
        <motion.div aria-hidden style={{ y: heroY, opacity: heroO }} className="absolute inset-0 -z-10 scale-110 [mask-image:linear-gradient(90deg,transparent_0%,#000_55%)]">
          <ShaderAnimation variant={theme} speed={0.35} />
        </motion.div>
        <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,var(--bg-canvas)_25%,color-mix(in_oklab,var(--bg-canvas)_55%,transparent)_65%,transparent)]" />
        <div className="flex flex-col gap-6 p-6 sm:p-8 lg:flex-row lg:items-end lg:justify-between lg:p-10">
          <div className="max-w-xl">
            <motion.p {...enter(0.3)} className="text-sm font-semibold text-brand dark:text-glow">
              {SEMESTER_LABEL}
            </motion.p>
            <h1 className="mt-2 text-[clamp(2.2rem,5vw,3.6rem)] leading-[1] font-extrabold tracking-[-0.04em] text-strong">
              <SplitReveal text="Jadwal Kuliah," animateNow={ready} delay={0.35} />
              <br />
              <SplitReveal text="tanpa" accent="bentrok." animateNow={ready} delay={0.5} />
            </h1>
            <motion.p {...enter(0.7)} className="mt-4 text-sm leading-relaxed text-body sm:text-base">
              Hai {user.name.split(" ")[0]} — semua kuliah, praktikum, dan tutorial semester ini ada di sini. Bentrok terdeteksi otomatis, pengingat bisa diatur per kelas, dan semuanya tersinkron ke Google Calendar.
            </motion.p>
            <motion.div {...enter(0.85)} className="mt-6 flex flex-wrap gap-2">
              <motion.button
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => openAdd()}
                className="group relative flex h-12 items-center gap-2 overflow-hidden rounded-pill bg-[linear-gradient(135deg,#1D4ED8_0%,#2563EB_45%,#38BDF8_120%)] px-5 text-sm font-semibold text-white shadow-[0_1px_0_0_rgba(255,255,255,0.35)_inset,0_14px_32px_-10px_rgba(37,99,235,0.8)] sm:px-6"
              >
                <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 animate-shine bg-gradient-to-r from-transparent via-white/40 to-transparent" />
                <Plus className="size-[18px] transition-transform duration-300 group-hover:rotate-90" /> Tambah jadwal
              </motion.button>
              <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.95 }} onClick={exportIcs} className="glass flex h-12 items-center gap-2 rounded-pill px-4 text-sm font-semibold text-strong sm:px-5">
                <Download className="size-4" /> Ekspor .ics
              </motion.button>
            </motion.div>
          </div>
          <motion.div {...enter(0.6)}>
            <UpNext sessions={sessions} clock={clock} onOpen={(s) => setDetailId(s.id)} />
          </motion.div>
        </div>
      </motion.section>

      {/* ─────────── Stats ─────────── */}
      <motion.section variants={staggerParent(0.08, ready ? 0.9 : 0)} initial="hidden" animate={ready ? "show" : "hidden"} className="mb-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Ringkasan jadwal">
        <motion.div variants={fadeUp}>
          <SpotlightCard className="h-full p-5">
            <Stat icon={GraduationCap} label={`Total SKS · ${stats.subs.length} mata kuliah`} tone="cobalt">
              <CountUp to={stats.sks} />
            </Stat>
            <div className="relative z-10 mt-4 flex h-2 gap-0.5 overflow-hidden rounded-full">
              {stats.subs.map((k) => (
                <motion.span key={k} layout title={`${course(k).name}: ${course(k).sks} SKS`} style={{ flex: course(k).sks, background: course(k).color }} />
              ))}
            </div>
          </SpotlightCard>
        </motion.div>
        <motion.div variants={fadeUp}>
          <SpotlightCard className="h-full p-5">
            <Stat icon={Layers} label="Pertemuan per minggu" tone="violet">
              <CountUp to={stats.count} />
            </Stat>
            <p className="num relative z-10 mt-4 flex flex-wrap gap-1.5 text-[11px] whitespace-nowrap">
              <span className="rounded-pill bg-mk-violet/12 px-2 py-0.5 font-semibold text-mk-violet">{stats.byType.kuliah} kuliah</span>
              <span className="rounded-pill bg-muted px-2 py-0.5 font-semibold text-body">{stats.byType.lain} praktikum &amp; tutorial</span>
            </p>
          </SpotlightCard>
        </motion.div>
        <motion.div variants={fadeUp}>
          <SpotlightCard className="h-full p-5">
            <Stat icon={Clock3} label="Jam kuliah per minggu" tone="sky">
              <CountUp to={stats.hours} decimals={1} suffix=" jam" />
            </Stat>
            <div className="relative z-10 mt-3 flex h-10 items-end gap-1">
              {stats.perDay.map((m, i) => (
                <motion.span
                  key={i}
                  title={`${DAYS[i]}: ${(m / 60).toFixed(1)} jam`}
                  className="flex-1 rounded-t-[4px] bg-[linear-gradient(180deg,var(--mk-sky),color-mix(in_oklab,var(--mk-sky)_35%,transparent))]"
                  initial={{ height: 0 }}
                  whileInView={{ height: `${Math.max(6, (m / Math.max(...stats.perDay, 1)) * 100)}%` }}
                  viewport={{ once: true }}
                  animate={{ opacity: i === stats.busiest ? 1 : 0.45 }}
                  transition={{ delay: 0.2 + i * 0.05, duration: 0.6, ease: EASE }}
                />
              ))}
            </div>
            <p className="relative z-10 mt-1.5 flex justify-between text-[10px] text-subtle">
              {DAYS_SHORT.map((d, i) => (
                <span key={d} className={cn("flex-1 text-center", i === stats.busiest && "font-bold text-mk-sky")}>
                  {d}
                </span>
              ))}
            </p>
          </SpotlightCard>
        </motion.div>
        <motion.div variants={fadeUp}>
          <SpotlightCard className="h-full p-5">
            <Stat icon={CalendarCheck2} label="Tersinkron ke Google Calendar" tone="emerald" live={syncing ? "Menyinkron" : "Dua arah"}>
              <CountUp to={stats.synced} />
              <span className="num text-lg text-subtle">/{stats.count}</span>
            </Stat>
            <AnimatePresence mode="wait" initial={false}>
              {clashPairs ? (
                <motion.button key="clash" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} onClick={showFirstClash} className="relative z-10 mt-4 flex w-full items-center gap-1.5 rounded-md bg-mk-rose/10 px-2.5 py-1.5 text-left text-[11px] font-semibold text-mk-rose hover:bg-mk-rose/15">
                  <AlertTriangle className="size-3.5 shrink-0" /> {clashPairs} jadwal bentrok
                  <ChevronRight className="ml-auto size-3.5" />
                </motion.button>
              ) : (
                <motion.p key="ok" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="relative z-10 mt-4 flex items-center gap-1.5 rounded-md bg-mk-emerald/10 px-2.5 py-1.5 text-[11px] font-semibold text-mk-emerald">
                  <CalendarCheck2 className="size-3.5" /> Tidak ada jadwal bentrok
                </motion.p>
              )}
            </AnimatePresence>
          </SpotlightCard>
        </motion.div>
      </motion.section>

      {/* ─────────── Schedule ─────────── */}
      <section ref={sectionRef} className="scroll-mt-24" aria-labelledby="sched-title">
        <Reveal className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="sched-title" className="text-2xl font-bold tracking-tight text-strong sm:text-[1.7rem]">
              {week >= 1 && week <= SEMESTER_WEEKS ? (
                <>
                  Minggu ke-<span className="num">{week}</span> <span className="font-serif font-normal italic text-brand dark:text-glow">dari {SEMESTER_WEEKS}</span>
                </>
              ) : (
                "Di luar masa kuliah"
              )}
            </h2>
            <div className="mt-1.5 flex items-center gap-3">
              <p className="num text-sm text-subtle">{monday ? fmtWeekRange(monday, sessions.some((s) => s.day === 5) ? 6 : 5) : "Memuat tanggal…"}</p>
              <div className="hidden h-1 w-28 overflow-hidden rounded-full bg-line sm:block" aria-hidden>
                <motion.div className="h-full rounded-full bg-[linear-gradient(90deg,#2563EB,#38BDF8)]" animate={{ width: `${(Math.min(Math.max(week, 0), SEMESTER_WEEKS) / SEMESTER_WEEKS) * 100}%` }} transition={{ duration: 0.8, ease: EASE }} />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-pill border border-line bg-[var(--bg-surface-solid)] p-1">
              <IconBtn label="Minggu sebelumnya" onClick={() => setOffset((o) => o - 1)} disabled={!now || week <= 1}>
                <ChevronLeft className="size-4" />
              </IconBtn>
              <motion.button whileTap={{ scale: 0.94 }} onClick={() => setOffset(0)} disabled={offset === 0} className={cn("h-8 rounded-pill px-3 text-xs font-semibold transition-colors", offset === 0 ? "text-subtle" : "bg-brand-soft text-brand dark:text-glow")}>
                Minggu ini
              </motion.button>
              <IconBtn label="Minggu berikutnya" onClick={() => setOffset((o) => o + 1)} disabled={!now || week >= SEMESTER_WEEKS}>
                <ChevronRight className="size-4" />
              </IconBtn>
            </div>
            <div role="tablist" aria-label="Tampilan jadwal" className="flex items-center gap-1 rounded-pill border border-line bg-[var(--bg-surface-solid)] p-1">
              {VIEWS.map((v) => {
                const Icon = v.icon
                const on = view === v.key
                return (
                  <motion.button key={v.key} role="tab" aria-selected={on} whileTap={{ scale: 0.94 }} onClick={() => setView(v.key)} className={cn("relative flex h-8 items-center gap-1.5 rounded-pill px-3 text-xs font-semibold transition-colors", on ? "text-white" : "text-body hover:text-strong")}>
                    {on && <motion.span layoutId="sched-view" className="absolute inset-0 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] shadow-[0_8px_20px_-8px_rgba(37,99,235,0.9)]" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                    <Icon className="relative size-3.5" />
                    <span className="relative">{v.label}</span>
                  </motion.button>
                )
              })}
            </div>
          </div>
        </Reveal>

        {/* toolbar */}
        <Reveal delay={0.1} className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative lg:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-subtle" />
            <input
              ref={searchRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setQ("")}
              placeholder="Cari matkul, dosen, ruang…"
              aria-label="Cari jadwal"
              className="h-10 w-full rounded-pill border border-line bg-[var(--bg-surface-solid)] pr-9 pl-10 text-sm text-strong outline-none placeholder:text-subtle focus:border-brand"
            />
            <AnimatePresence>
              {q && (
                <motion.button initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} onClick={() => setQ("")} aria-label="Hapus pencarian" className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-pill text-subtle hover:bg-muted hover:text-strong">
                  <X className="size-3.5" />
                </motion.button>
              )}
            </AnimatePresence>
          </div>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5" role="group" aria-label="Filter mata kuliah">
            <Chip on={subject === "all"} onClick={() => setSubject("all")}>
              Semua
            </Chip>
            {usedSubjects.map((k) => (
              <Chip key={k} on={subject === k} color={course(k).color} onClick={() => setSubject(subject === k ? "all" : k)}>
                {course(k).short}
              </Chip>
            ))}
          </div>
          <motion.button whileTap={{ scale: 0.95 }} onClick={() => pulseSync({ title: "Google Calendar tersinkron", desc: `${stats.synced} jadwal up-to-date · perubahan dari GCal sudah ditarik.` })} disabled={syncing} className="flex h-9 shrink-0 items-center gap-2 self-start rounded-pill border border-line bg-[var(--bg-surface-solid)] px-3 text-xs font-semibold text-strong hover:border-brand/40 lg:self-auto">
            <motion.span animate={syncing ? { rotate: 360 } : { rotate: 0 }} transition={syncing ? { repeat: Infinity, duration: 0.8, ease: "linear" } : { duration: 0 }}>
              <RefreshCw className={cn("size-3.5", syncing ? "text-brand dark:text-glow" : "text-mk-emerald")} />
            </motion.span>
            {syncing ? "Menyinkron…" : "Google Calendar"}
          </motion.button>
        </Reveal>

        <AnimatePresence>
          {filtering && (
            <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="num mb-3 overflow-hidden text-xs text-subtle" aria-live="polite">
              {filtered.length} dari {sessions.length} jadwal cocok
              {view === "minggu" && " · lainnya diredupkan"}
            </motion.p>
          )}
        </AnimatePresence>

        <Reveal delay={0.15} y={36}>
          <AnimatePresence mode="wait">
            <motion.div key={view} initial={{ opacity: 0, y: 16, filter: "blur(8px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: -12, filter: "blur(8px)" }} transition={{ duration: 0.45, ease: EASE }}>
              {view === "minggu" && (
                <WeekGrid
                  sessions={sessions}
                  conflicts={conflicts}
                  match={match}
                  dates={dates}
                  clock={weekClock}
                  onSelect={(s) => setDetailId(s.id)}
                  onSlot={(d, start) => openAdd({ day: d, start, end: Math.min(start + 100, GRID_END) })}
                />
              )}
              {view === "hari" && (
                <DayAgenda
                  sessions={filtered}
                  allSessions={sessions}
                  conflicts={conflicts}
                  day={day}
                  setDay={setDay}
                  dates={dates}
                  clock={weekClock}
                  onSelect={(s) => setDetailId(s.id)}
                  onAdd={(d) => openAdd({ day: d })}
                  onFocus={focusGap}
                />
              )}
              {view === "matkul" && <CourseList sessions={filtered} conflicts={conflicts} week={week} onSelect={(s) => setDetailId(s.id)} />}
            </motion.div>
          </AnimatePresence>
        </Reveal>
        <p className="mt-4 flex items-center gap-2 text-xs text-subtle">
          <CalendarRange className="size-3.5" /> Jadwal berulang tiap minggu sampai akhir semester · pengingat dikirim lewat browser & Google Calendar.
        </p>
      </section>

      <SessionDrawer session={detail} open={!!detail} sessions={sessions} clock={weekClock} onClose={() => setDetailId(null)} onEdit={edit} onDelete={remove} onUpdate={update} />
      <SessionForm draft={draft} sessions={sessions} onClose={() => setDraft(null)} onSave={save} />
    </>
  )
}

function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <motion.button whileTap={{ scale: 0.88 }} onClick={onClick} disabled={disabled} aria-label={label} className="grid size-8 place-items-center rounded-pill text-strong transition-colors hover:bg-brand-soft disabled:pointer-events-none disabled:opacity-35">
      {children}
    </motion.button>
  )
}

function Chip({ on, color, onClick, children }: { on: boolean; color?: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <motion.button
      whileTap={{ scale: 0.92 }}
      onClick={onClick}
      aria-pressed={on}
      className={cn("flex h-8 items-center gap-1.5 rounded-pill border px-3 text-xs font-semibold whitespace-nowrap transition-colors", on ? "text-strong" : "border-line bg-[var(--bg-surface-solid)] text-body hover:text-strong")}
      style={on ? { borderColor: color ?? "var(--brand-primary)", background: `color-mix(in oklab, ${color ?? "var(--brand-primary)"} 15%, var(--bg-surface-solid))` } : undefined}
    >
      {color && <span className="size-1.5 rounded-full" style={{ background: color }} />}
      {children}
    </motion.button>
  )
}
