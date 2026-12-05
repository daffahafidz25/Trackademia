"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { AlertTriangle, BookOpen, CalendarCheck2, CalendarRange, ChevronLeft, ChevronRight, Clock3, Download, GraduationCap, Layers, ListOrdered, Plus, RefreshCw, Search, X, type LucideIcon } from "lucide-react"
import { HeaderPrimary, HeaderSecondary, PageHeader } from "@/components/shared/page-header"
import { EASE, Reveal, SpotlightCard, fadeUp, staggerParent, useIntro } from "@/components/shared/primitives"
import { SchedCatalogProvider, useSchedCatalog } from "./catalog"
import { COMMAND_EVENT, Topbar } from "@/components/layout/app-shell"
import { useSemester, useUser } from "@/components/shared/user"
import { useBackend } from "@/components/shared/backend"
import { useGoogle } from "@/components/shared/google"
import { useToast } from "@/components/shared/toast"
import { useRemoteList } from "@/components/shared/backend"
import { api, downloadFile, errorText } from "@/lib/api"
import { CountUp, Stat } from "@/components/shared/stat"
import { cn } from "@/lib/utils"
import { CourseList } from "./course-list"
import { DayAgenda } from "./day-agenda"
import { SessionDrawer } from "./session-drawer"
import { SessionForm, blankDraft, type Draft } from "./session-form"
import { NextClassPopover } from "./up-next"
import { useNow } from "@/hooks/use-now"
import { WeekGrid } from "./week-grid"
import {
  DAYS,
  DAYS_SHORT,
  GRID_END,
  INITIAL_SESSIONS,
  SEMESTER_WEEKS,
  addDays,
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
  const sem = useSemester()
  const { course, courses } = useSchedCatalog()
  const { ready } = useIntro()
  const toast = useToast()
  const now = useNow()
  const { list: sessions, setList: setSessions, mutate, reload } = useRemoteList<ApiSession, Session>("/api/sessions", INITIAL_SESSIONS, fromApi, { waitForServer: true })
  const [view, setView] = useState<View>("minggu")
  const [offset, setOffset] = useState(0)
  const [day, setDay] = useState<DayIndex>(0)
  const [subject, setSubject] = useState<string | "all">("all")
  const [q, setQ] = useState("")
  const [detailId, setDetailId] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [syncing, setSyncing] = useState(false)
  const tmpSeq = useRef(0) // optimistic ids until the server returns the real one
  const google = useGoogle()
  const online = useBackend()
  /** null = backend offline (demo); otherwise real Google Calendar connection */
  const gLive = google.status !== null
  const calConnected = !!google.status?.calendar.connected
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
      linked: sessions.filter((s) => s.gcalLinked).length,
    }
  }, [sessions, course])

  /* actions */
  const pulseSync = (msg?: { title: string; desc: string }) => {
    if (gLive && !calConnected) return // nothing is sent to Google yet
    setSyncing(true)
    setTimeout(() => {
      setSyncing(false)
      if (msg) toast({ tone: "sync", ...msg })
    }, 1100)
  }
  const openAdd = (p: Partial<Draft> = {}) => setDraft(blankDraft({ day: view === "hari" ? day : clock && clock.day <= 5 ? (clock.day as DayIndex) : 0, ...p }))
  const save = (d: Draft) => {
    const editing = !!d.id
    const id = d.id ?? `tmp-${++tmpSeq.current}`
    const s: Session = { ...d, id, fresh: !editing }
    const body = toApi(s)
    if (editing) mutate((l) => l.map((x) => (x.id === id ? s : x)), () => api<ApiSession>(`/api/sessions/${id}`, { method: "PUT", json: body }), fromRow)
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
    mutate((l) => l.map((x) => (x.id === id ? { ...x, ...patch } : x)), () => api<ApiSession>(`/api/sessions/${id}`, { method: "PATCH", json: patch }), fromRow)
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
  const fromRow = (row: ApiSession) => setSessions((l) => l.map((x) => (x.id === row.id ? { ...fromApi(row), fresh: x.fresh } : x)))
  const syncCalendar = async () => {
    if (!gLive) {
      pulseSync({ title: "Google Calendar tersinkron", desc: `${stats.synced} jadwal up-to-date · perubahan dari GCal sudah ditarik.` })
      return
    }
    if (!calConnected) {
      google.connect("calendar", "/jadwal")
      return
    }
    setSyncing(true)
    try {
      const r = await google.syncCalendar()
      await reload()
      const parts = [
        r.updated && `${r.updated} jadwal diperbarui dari Google Calendar`,
        r.unlinked && `${r.unlinked} dilepas karena acaranya dihapus di Google`,
        `${r.pushed} jadwal tersinkron`,
      ].filter(Boolean)
      toast({ tone: "sync", title: "Google Calendar tersinkron", desc: parts.join(" · ") + "." })
    } catch (e) {
      toast({ tone: "info", title: "Sinkron Google Calendar gagal", desc: e instanceof Error ? e.message : "Coba lagi." })
    } finally {
      setSyncing(false)
    }
  }
  // the .ics file is built by the backend (GET /api/sessions/export.ics, app/routers/schedule.py)
  const exportIcs = async () => {
    if (!online) {
      toast({ tone: "info", title: "Ekspor butuh server", desc: "Mode demo (offline) tidak bisa membuat file .ics." })
      return
    }
    try {
      const name = await downloadFile("/api/sessions/export.ics", "jadwal-kuliah-trackademia.ics")
      toast({ tone: "success", title: `${name} diunduh`, desc: "Impor ke Google Calendar, Apple Calendar, atau Outlook." })
    } catch (e) {
      toast({ tone: "info", title: "Ekspor gagal", desc: errorText(e) })
    }
  }
  const focusGap = (gap: number, after: Session) => {
    const n = Math.max(1, Math.floor(gap / 30))
    toast({ tone: "info", title: "Sesi fokus dijadwalkan", desc: `${n}× Pomodoro 25 menit mulai ${fmt(after.end + 5)}, setelah ${course(after.subject).short}.` })
  }
  const showFirstClash = () => {
    const s = sessions.find((x) => conflicts.has(x.id))
    if (s) setDetailId(s.id)
  }

  return (
    <>
      <Topbar crumbs={["Academic Tracker", sem.label, "Jadwal Kuliah"]} search="Cari matkul, dosen, ruang…" />

      {/* ─────────── Header (ringkas) ─────────── */}
      <PageHeader
        eyebrow={sem.eyebrow}
        title="Jadwal Kuliah"
        accent="tanpa bentrok."
        subtitle={
          <>
            Hai {user.name.split(" ")[0]} ·{" "}
            {stats.count ? (
              <span className="num">
                {stats.count} pertemuan/minggu · {stats.sks} SKS
              </span>
            ) : (
              "belum ada jadwal, tambahkan kelas pertamamu"
            )}
          </>
        }
        actions={
          <>
            <NextClassPopover sessions={sessions} clock={clock} onOpen={(s) => setDetailId(s.id)} />
            <HeaderSecondary onClick={exportIcs} aria-label="Ekspor jadwal ke .ics">
              <Download className="size-4" /> <span className="hidden sm:inline">Ekspor .ics</span>
            </HeaderSecondary>
            <HeaderPrimary onClick={() => openAdd()}>
              <Plus className="size-[18px] transition-transform duration-300 group-hover:rotate-90" /> Tambah<span className="hidden sm:inline"> jadwal</span>
            </HeaderPrimary>
          </>
        }
      />

      {/* ─────────── Stats ─────────── */}
      <motion.section variants={staggerParent(0.08, ready ? 0.4 : 0)} initial="hidden" animate={ready ? "show" : "hidden"} className="mb-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Ringkasan jadwal">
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
            <Stat icon={CalendarCheck2} label={gLive && !calConnected ? "Google Calendar belum terhubung" : "Tersinkron ke Google Calendar"} tone="emerald" live={syncing ? "Menyinkron" : gLive && !calConnected ? undefined : "Dua arah"}>
              <CountUp to={gLive && calConnected ? stats.linked : stats.synced} />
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
          <motion.button whileTap={{ scale: 0.95 }} onClick={syncCalendar} disabled={syncing} className="flex h-9 shrink-0 items-center gap-2 self-start rounded-pill border border-line bg-[var(--bg-surface-solid)] px-3 text-xs font-semibold text-strong hover:border-brand/40 lg:self-auto">
            <motion.span animate={syncing ? { rotate: 360 } : { rotate: 0 }} transition={syncing ? { repeat: Infinity, duration: 0.8, ease: "linear" } : { duration: 0 }}>
              <RefreshCw className={cn("size-3.5", syncing ? "text-brand dark:text-glow" : "text-mk-emerald")} />
            </motion.span>
            {syncing ? "Menyinkron…" : gLive && !calConnected ? "Hubungkan Google Calendar" : "Google Calendar"}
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
