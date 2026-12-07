"use client"

import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { AlertTriangle, BookOpen, CalendarCheck2, CalendarDays, CalendarHeart, CalendarRange, ChevronLeft, ChevronRight, Clock3, Download, GraduationCap, Layers, ListOrdered, Plus, RefreshCw, Search, X, type LucideIcon } from "lucide-react"
import { HeaderPrimary, HeaderSecondary, PageHeader } from "@/components/shared/page-header"
import { EASE, Reveal, SpotlightCard, fadeUp, staggerParent, useIntro } from "@/components/shared/primitives"
import { SchedCatalogProvider, isEvent, useSchedCatalog } from "./catalog"
import { COMMAND_EVENT, Topbar } from "@/components/layout/app-shell"
import { firstName, parseDay, useSemester, useSemesterDates, useUser } from "@/components/shared/user"
import { useBackend } from "@/components/shared/backend"
import { useGoogle } from "@/components/shared/google"
import { useScheduleStats } from "./use-stats"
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
import { MonthView } from "./month-view"
import { useTaskWorkspace } from "@/features/tasks/workspace"
import {
  DAYS,
  DAYS_SHORT,
  DAY_END,
  INITIAL_SESSIONS,
  MONTHS_LONG,
  WEEK,
  addDays,
  clockOf,
  conflictIds,
  dayIndexOf,
  fmt,
  fmtWeekRange,
  mondayOf,
  isoDay,
  sameDay,
  type DayIndex,
  type Session,
} from "./data"

type ApiSession = Omit<Session, "note" | "fresh" | "subject" | "title" | "tone" | "date"> & { note: string | null; subject: string | null; title: string | null; tone: Session["tone"] | null; date: string | null }
const fromApi = (r: ApiSession): Session => ({ ...r, subject: r.subject ?? "", title: r.title ?? undefined, tone: r.tone ?? undefined, date: r.date ?? undefined, note: r.note ?? undefined, reminder: r.reminder as Session["reminder"] })
/** a kegiatan (bukan jadwal kuliah) goes out as subject null + its own title & tone */
const toApi = ({ subject, title, tone, date, type, day, start, end, room, note, reminder, synced }: Session) =>
  subject ? { subject, type, day, start, end, room, note: note ?? null, reminder, synced } : { subject: null, title, tone, date, type, day, start, end, room, note: note ?? null, reminder, synced }

type View = "minggu" | "bulan" | "hari" | "matkul"
const VIEWS: { key: View; label: string; icon: LucideIcon }[] = [
  { key: "minggu", label: "Minggu", icon: CalendarRange },
  { key: "bulan", label: "Bulan", icon: CalendarDays },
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
  // masa perkuliahan (Pengaturan → Akademik): "Minggu ke-X dari Y", libur outside it
  const term = useSemesterDates()
  const { course, courses, ofSession } = useSchedCatalog()
  const { ready } = useIntro()
  const toast = useToast()
  // tugas: deadlines on the week grid, click → the same task drawer as on /tugas
  const taskWs = useTaskWorkspace()
  const now = useNow()
  const { list: sessions, setList: setSessions, mutate, reload } = useRemoteList<ApiSession, Session>("/api/sessions", INITIAL_SESSIONS, fromApi, { waitForServer: true })
  const [view, setView] = useState<View>("minggu")
  /** date being looked at (week / month around it); null = today. Any week or month, no limit. */
  const [cursor, setCursor] = useState<Date | null>(null)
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
  const dateRef = useRef<HTMLInputElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const sectionRef = useRef<HTMLElement>(null)

  /* first client tick: open today's tab, and the compact day view on phones */
  useEffect(() => {
    const t = setTimeout(() => {
      const d = dayIndexOf(new Date())
      setDay(d as DayIndex)
      if (window.matchMedia("(max-width: 767px)").matches) setView("hari")
    }, 0)
    return () => clearTimeout(t)
  }, [])

  /* Ctrl/⌘+K + topbar search → focus the schedule search */
  useEffect(() => {
    const go = (e: Event) => {
      e.preventDefault() // handled here: the global search stays closed
      sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
      setTimeout(() => searchRef.current?.focus({ preventScroll: true }), 350)
    }
    window.addEventListener(COMMAND_EVENT, go)
    return () => {
      window.removeEventListener(COMMAND_EVENT, go)
    }
  }, [])


  /* time */
  const clock = now ? clockOf(now) : null
  const base = cursor ?? now
  const monday = base ? mondayOf(base) : null
  const dates = monday ? WEEK.map((i) => addDays(monday, i)) : null
  const week = monday ? term.weekOf(monday) : 0
  const isThisWeek = !!now && !!monday && sameDay(monday, mondayOf(now))
  const isThisMonth = !!now && !!base && base.getFullYear() === now.getFullYear() && base.getMonth() === now.getMonth()
  const atToday = view === "bulan" ? isThisMonth : isThisWeek
  const weekClock = isThisWeek ? clock : null
  /** per weekday column: the date is outside the masa perkuliahan → libur, no kuliah shown */
  const off = dates ? dates.map((d) => !term.contains(d)) : undefined
  /** shown in the visible week: a kuliah on a semester day, a kegiatan only in the week of its date */
  const inWeek = (s: Session) => (s.date ? !!dates && isoDay(dates[s.day]) === s.date : !off?.[s.day])
  const todayIso = now ? isoDay(now) : null
  // the real current week (Kelas berikutnya popover), whatever week is on screen
  const nowDates = now ? WEEK.map((i) => addDays(mondayOf(now), i)) : null
  const thisWeek = sessions.filter((s) => (s.date ? !!nowDates && isoDay(nowDates[s.day]) === s.date : !!nowDates && term.contains(nowDates[s.day])))
  const step = (dir: 1 | -1) => {
    if (!base) return
    setCursor(view === "bulan" ? new Date(base.getFullYear(), base.getMonth() + dir, 1) : addDays(base, dir * 7))
  }
  const goTo = (d: Date, toView?: View) => {
    setCursor(now && sameDay(d, now) ? null : d)
    setDay(dayIndexOf(d) as DayIndex)
    if (toView) setView(toView)
  }

  /* derived */
  // clashes of the week on screen (a kegiatan only clashes in its own week)
  const weekSessions = sessions.filter(inWeek)
  const conflicts = conflictIds(weekSessions)
  const query = q.trim().toLowerCase()
  const match = (s: Session) => {
    if (subject !== "all" && s.subject !== subject) return false
    if (!query) return true
    const c = ofSession(s)
    return [c.name, c.short, c.code, c.lecturer, s.room, s.type, DAYS[s.day]].some((v) => v.toLowerCase().includes(query))
  }
  const filtered = sessions.filter(match)
  const filtering = subject !== "all" || !!query
  const usedSubjects = courses.filter((c) => sessions.some((s) => s.subject === c.key)).map((c) => c.key)
  const hasEvents = sessions.some(isEvent)
  const detail = sessions.find((s) => s.id === detailId) ?? null

  // the stat cards come from the backend (app/routers/schedule.py); highlighting clashes in the grid stays here
  const stats = useScheduleStats(sessions)
  const clashPairs = stats.clashPairs

  /* actions */
  const pulseSync = (msg?: { title: string; desc: string }) => {
    if (gLive && !calConnected) return // nothing is sent to Google yet
    setSyncing(true)
    setTimeout(() => {
      setSyncing(false)
      if (msg) toast({ tone: "sync", ...msg })
    }, 1100)
  }
  const openAdd = (p: Partial<Draft> = {}) => setDraft(blankDraft({ day: view === "hari" ? day : clock ? (clock.day as DayIndex) : 0, ...p }, dates))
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
    toast({ tone: "success", title: editing ? "Jadwal diperbarui" : "Jadwal ditambahkan", desc: `${ofSession(s).name} · ${DAYS[s.day]} ${fmt(s.start)}–${fmt(s.end)}` })
    if (s.synced) setTimeout(() => pulseSync({ title: "Google Calendar tersinkron", desc: `“${ofSession(s).name}” muncul berulang tiap ${DAYS[s.day]}.` }), 600)
    setTimeout(() => setSessions((l) => l.map((x) => (x.fresh ? { ...x, fresh: false } : x))), 3200)
  }
  const remove = (s: Session) => {
    setDetailId(null)
    mutate((l) => l.filter((x) => x.id !== s.id), () => api(`/api/sessions/${s.id}`, { method: "DELETE" }))
    toast({ tone: "info", title: "Jadwal dihapus", desc: `${ofSession(s).name} (${s.type}) ${DAYS[s.day]} ${fmt(s.start)}${s.synced ? " — juga dihapus dari Google Calendar." : "."}` })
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
    toast({ tone: "info", title: "Sesi fokus dijadwalkan", desc: `${n}× Pomodoro 25 menit mulai ${fmt(after.end + 5)}, setelah ${ofSession(after).short}.` })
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
            {firstName(user) ? `Hai ${firstName(user)} · ` : ""}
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
            <NextClassPopover sessions={thisWeek} clock={clock} onOpen={(s) => setDetailId(s.id)} />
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
            <Stat icon={GraduationCap} label={`Total SKS · ${stats.courses.length} mata kuliah`} tone="cobalt">
              <CountUp to={stats.sks} />
            </Stat>
            <div className="relative z-10 mt-4 flex h-2 gap-0.5 overflow-hidden rounded-full">
              {stats.courses.map(({ key: k, sks }) => (
                <motion.span key={k} layout title={`${course(k).name}: ${sks} SKS`} style={{ flex: sks, background: course(k).color }} />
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
              <span className="rounded-pill bg-mk-violet/12 px-2 py-0.5 font-semibold text-mk-violet">{stats.kuliah} kuliah</span>
              <span className="rounded-pill bg-muted px-2 py-0.5 font-semibold text-body">{stats.other} praktikum, kuis &amp; lainnya</span>
              {stats.events > 0 && <span className="rounded-pill bg-mk-amber/12 px-2 py-0.5 font-semibold text-mk-amber">+{stats.events} kegiatan mendatang</span>}
            </p>
          </SpotlightCard>
        </motion.div>
        <motion.div variants={fadeUp}>
          <SpotlightCard className="h-full p-5">
            <Stat icon={Clock3} label="Jam kuliah per minggu" tone="sky">
              <CountUp to={stats.hours} decimals={1} suffix=" jam" />
            </Stat>
            <div className="relative z-10 mt-3 flex h-10 items-end gap-1">
              {stats.minutesPerDay.map((m, i) => (
                <motion.span
                  key={i}
                  title={`${DAYS[i]}: ${(m / 60).toFixed(1)} jam`}
                  className="flex-1 rounded-t-[4px] bg-[linear-gradient(180deg,var(--mk-sky),color-mix(in_oklab,var(--mk-sky)_35%,transparent))]"
                  initial={{ height: 0 }}
                  whileInView={{ height: `${Math.max(6, (m / Math.max(...stats.minutesPerDay, 1)) * 100)}%` }}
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
              <span className="num text-lg text-subtle">/{stats.count + stats.events}</span>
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
              {view === "bulan" && base ? (
                <>
                  {MONTHS_LONG[base.getMonth()]} <span className="num font-serif font-normal italic text-brand dark:text-glow">{base.getFullYear()}</span>
                </>
              ) : week >= 1 && week <= term.weeks ? (
                <>
                  Minggu ke-<span className="num">{week}</span> <span className="font-serif font-normal italic text-brand dark:text-glow">dari {term.weeks}</span>
                </>
              ) : week < 1 ? (
                "Sebelum masa kuliah"
              ) : (
                "Libur semester"
              )}
            </h2>
            <div className="mt-1.5 flex items-center gap-3">
              <p className="num text-sm text-subtle">{!monday ? "Memuat tanggal…" : view === "bulan" ? (week >= 1 && week <= term.weeks ? `Minggu ke-${week} dari ${term.weeks} · masa kuliah` : "Di luar masa kuliah") : fmtWeekRange(monday, 7)}</p>
              <div className="hidden h-1 w-28 overflow-hidden rounded-full bg-line sm:block" aria-hidden>
                <motion.div className="h-full rounded-full bg-[linear-gradient(90deg,#2563EB,#38BDF8)]" animate={{ width: `${(Math.min(Math.max(week, 0), term.weeks) / term.weeks) * 100}%` }} transition={{ duration: 0.8, ease: EASE }} />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-pill border border-line bg-[var(--bg-surface-solid)] p-1">
              <IconBtn label={view === "bulan" ? "Bulan sebelumnya" : "Minggu sebelumnya"} onClick={() => step(-1)} disabled={!now}>
                <ChevronLeft className="size-4" />
              </IconBtn>
              <motion.button whileTap={{ scale: 0.94 }} onClick={() => now && goTo(now)} disabled={atToday} className={cn("h-8 rounded-pill px-3 text-xs font-semibold whitespace-nowrap transition-colors", atToday ? "text-subtle" : "bg-brand-soft text-brand dark:text-glow")}>
                {view === "bulan" ? "Bulan ini" : "Minggu ini"}
              </motion.button>
              <IconBtn label={view === "bulan" ? "Bulan berikutnya" : "Minggu berikutnya"} onClick={() => step(1)} disabled={!now}>
                <ChevronRight className="size-4" />
              </IconBtn>
            </div>
            {/* a transparent <input type=date> on top only opens on its tiny calendar icon in Chrome — open the native picker explicitly */}
            <div className="relative">
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => {
                  const el = dateRef.current
                  if (!el) return
                  try {
                    el.showPicker()
                  } catch {
                    el.focus()
                  }
                }}
                aria-label="Lompat ke tanggal"
                title="Lompat ke tanggal"
                className="flex h-10 items-center gap-1.5 rounded-pill border border-line bg-[var(--bg-surface-solid)] px-3 text-xs font-semibold text-strong transition-colors hover:border-brand/40 focus-visible:border-brand"
              >
                <CalendarDays className="size-3.5 text-brand dark:text-glow" />
                <span className="hidden sm:inline">Pilih tanggal</span>
              </motion.button>
              <input
                ref={dateRef}
                type="date"
                tabIndex={-1}
                aria-hidden
                value={base ? isoDay(base) : ""}
                onChange={(e) => e.target.value && goTo(parseDay(e.target.value))}
                className="pointer-events-none absolute bottom-0 left-0 h-px w-full opacity-0 [color-scheme:light] dark:[color-scheme:dark]"
              />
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
            {hasEvents && (
              <Chip on={subject === ""} onClick={() => setSubject(subject === "" ? "all" : "")}>
                <CalendarHeart className="size-3.5" /> Kegiatan lain
              </Chip>
            )}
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
                  sessions={weekSessions}
                  conflicts={conflicts}
                  match={match}
                  dates={dates}
                  clock={weekClock}
                  onSelect={(s) => setDetailId(s.id)}
                  onSlot={(d, start) => openAdd({ day: d, start, end: Math.min(start + 100, DAY_END) })}
                  tasks={taskWs.tasks}
                  onTask={(t) => taskWs.openTask(t)}
                  off={off}
                />
              )}
              {view === "bulan" && base && (
                <MonthView month={base} sessions={sessions} match={match} tasks={taskWs.tasks} today={now} semester={term} onDay={(d) => goTo(d, "hari")} onTask={(t) => taskWs.openTask(t)} />
              )}
              {view === "hari" && (
                <DayAgenda
                  sessions={filtered.filter(inWeek)}
                  allSessions={weekSessions}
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
              {view === "matkul" && <CourseList sessions={filtered} conflicts={conflicts} week={week} weeks={term.weeks} today={todayIso} onSelect={(s) => setDetailId(s.id)} />}
            </motion.div>
          </AnimatePresence>
        </Reveal>
        <p className="mt-4 flex items-center gap-2 text-xs text-subtle">
          <CalendarRange className="size-3.5" /> Jadwal berulang tiap minggu sampai akhir semester · pengingat dikirim lewat browser & Google Calendar.
        </p>
      </section>

      <SessionDrawer session={detail} open={!!detail} sessions={sessions} clock={weekClock} nowClock={clock} today={todayIso} onClose={() => setDetailId(null)} onEdit={edit} onDelete={remove} onUpdate={update} />
      <SessionForm draft={draft} sessions={sessions} onClose={() => setDraft(null)} onSave={save} />
      {taskWs.elements}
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
