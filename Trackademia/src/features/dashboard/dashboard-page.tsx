"use client"

import { FocusAnalytics } from "@/features/focus-timer/analytics"

import { useEffect, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { AlarmClock, BellRing, CheckCheck, CheckCircle2, CircleAlert, Flame, ListChecks, Plus, Timer, Trash2 } from "lucide-react"
import Link from "next/link"
import { Topbar } from "@/components/layout/app-shell"
import { useCourses } from "@/components/shared/courses"
import { HeaderPrimary, HeaderSecondary, PageHeader } from "@/components/shared/page-header"
import { EASE, Reveal, SpotlightCard, fadeUp, staggerParent, useIntro } from "@/components/shared/primitives"
import { CountUp, Stat } from "@/components/shared/stat"
import { useSemester, useUser } from "@/components/shared/user"
import { cn } from "@/lib/utils"
import { LEVELS, fmtDeadline, isDone, isLate, nextReminder, progress, timeLeft, type Notif } from "@/features/tasks/data"
import { LevelChip, ProgressBar } from "@/features/tasks/task-drawer"
import { NOTIF_ICON, useNotifs } from "@/features/notifications/notifications"
import { useTaskWorkspace } from "@/features/tasks/workspace"
import { useFocusTimer } from "@/features/focus-timer/timer"

type Window = "3" | "7" | "all"
/** WBS (Radit): Dashboard — ringkasan progres, tugas mendesak + filter, dan notifikasi/pengingat. */
export function DashboardPage() {
  const sem = useSemester()
  const { user } = useUser()
  const { ready } = useIntro()
  const { courses, courseOf } = useCourses()
  const notif = useNotifs()
  const timer = useFocusTimer()
  const ws = useTaskWorkspace()
  const { tasks, now, cfg } = ws
  const [subject, setSubject] = useState("all")
  const [level, setLevel] = useState<number | "all">("all")
  const [win, setWin] = useState<Window>("7")

  // the topbar bell links to #notifikasi — scroll there once the page has painted
  useEffect(() => {
    if (location.hash !== "#notifikasi") return
    const t = setTimeout(() => document.getElementById("notifikasi")?.scrollIntoView({ behavior: "smooth", block: "start" }), 600)
    return () => clearTimeout(t)
  }, [])

  const open = tasks.filter((t) => !isDone(t))
  const done = tasks.length - open.length
  const late = now ? open.filter((t) => isLate(t, now)) : []
  const soon = now ? open.filter((t) => t.deadline >= now && t.deadline - now <= 7 * 864e5) : []
  const doneWeek = now ? tasks.filter((t) => t.doneAt && now - t.doneAt <= 7 * 864e5).length : 0
  const urgent = open
    .filter((t) => (subject === "all" || t.subject === subject) && (level === "all" || t.level === level) && (win === "all" || !now || t.deadline - now <= +win * 864e5))
    .sort((a, b) => a.deadline - b.deadline)
  const perCourse = courses
    .map((c) => ({ c, n: open.filter((t) => t.subject === c.key).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
  const none = open.filter((t) => !t.subject).length
  const maxBar = Math.max(1, none, ...perCourse.map((x) => x.n))
  const ratio = tasks.length ? done / tasks.length : 0
  const unread = notif.unread
  const first = user.name.split(" ")[0]

  return (
    <>
      <Topbar crumbs={["Academic Tracker", sem.label, "Dashboard"]} search="Cari…" />
      <PageHeader
        eyebrow={sem.eyebrow}
        title={`Halo, ${first}`}
        accent="siap produktif?"
        subtitle={
          <span>
            <span className="num font-semibold text-strong">{open.length}</span> tugas belum selesai
            {late.length > 0 && (
              <>
                {" · "}
                <span className="num font-semibold text-mk-rose">{late.length}</span> <span className="text-mk-rose">terlambat</span>
              </>
            )}
          </span>
        }
        actions={
          <>
            <HeaderSecondary onClick={timer.openPanel} aria-label="Buka Focus Timer">
              <Timer className="size-4" /> <span className="hidden sm:inline">Focus Timer</span>
            </HeaderSecondary>
            <HeaderSecondary onClick={ws.openReminders} aria-label="Atur pengingat">
              <BellRing className="size-4" /> <span className="hidden lg:inline">Pengingat</span>
            </HeaderSecondary>
            <HeaderPrimary onClick={() => ws.openTask()}>
              <Plus className="size-[18px] transition-transform duration-300 group-hover:rotate-90" /> Tambah<span className="hidden sm:inline"> tugas</span>
            </HeaderPrimary>
          </>
        }
      />

      <Link href="/wrapped" className="mb-5 block rounded-xl bg-gradient-to-br from-blue-800 to-sky-600 p-5 text-white"><span className="text-xs font-semibold uppercase tracking-widest">Semester Wrapped</span><h2 className="mt-1 text-xl font-bold">Lihat Semester Wrapped Kamu!</h2><p className="text-sm text-sky-100">Kilas balik produktivitas semester · preview jika semester masih berjalan</p></Link>
      <FocusAnalytics />
      {/* ─────────── Stats ─────────── */}
      <motion.section
        variants={staggerParent(0.08, ready ? 0.3 : 0)}
        initial="hidden"
        animate={ready ? "show" : "hidden"}
        className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
        aria-label="Ringkasan tugas"
      >
        {(
          [
            [ListChecks, "Tugas aktif", "cobalt", open.length],
            [CircleAlert, "Terlambat", "rose", late.length],
            [Flame, "Deadline 7 hari", "amber", soon.length],
            [CheckCircle2, "Selesai minggu ini", "emerald", doneWeek],
          ] as const
        ).map(([icon, label, tone, v]) => (
          <motion.div key={label} variants={fadeUp}>
            <SpotlightCard className="h-full p-4 sm:p-5">
              <Stat icon={icon} label={label} tone={tone}>
                <CountUp to={v} />
              </Stat>
            </SpotlightCard>
          </motion.div>
        ))}
      </motion.section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* ─────────── Urgent list ─────────── */}
        <Reveal y={30} className="surface min-w-0 rounded-xl">
          <div className="flex flex-wrap items-center gap-2 border-b border-line p-4 sm:p-5">
            <div className="mr-auto">
              <h2 className="text-base font-bold text-strong">Tugas mendesak</h2>
              <p className="text-xs text-subtle">Urut dari deadline terdekat · pengingat berikutnya ikut ditampilkan</p>
            </div>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              aria-label="Filter mata kuliah"
              className="h-9 max-w-[11rem] rounded-pill border border-line bg-[var(--bg-surface-solid)] px-3 text-xs font-semibold text-strong outline-none focus:border-brand"
            >
              <option value="all">Semua matkul</option>
              {courses.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={String(level)}
              onChange={(e) => setLevel(e.target.value === "all" ? "all" : +e.target.value)}
              aria-label="Filter tingkat kesulitan"
              className="h-9 rounded-pill border border-line bg-[var(--bg-surface-solid)] px-3 text-xs font-semibold text-strong outline-none focus:border-brand"
            >
              <option value="all">Semua tingkat</option>
              {LEVELS.map((l, i) => (
                <option key={l} value={i}>
                  {l}
                </option>
              ))}
            </select>
            <div className="flex rounded-pill border border-line bg-[var(--bg-surface-solid)] p-0.5" role="radiogroup" aria-label="Rentang deadline">
              {(
                [
                  ["3", "3 hari"],
                  ["7", "7 hari"],
                  ["all", "Semua"],
                ] as [Window, string][]
              ).map(([k, l]) => (
                <button
                  key={k}
                  role="radio"
                  aria-checked={win === k}
                  onClick={() => setWin(k)}
                  className={cn("relative rounded-pill px-2.5 py-1.5 text-[11px] font-semibold", win === k ? "text-white" : "text-body hover:text-strong")}
                >
                  {win === k && (
                    <motion.span
                      layoutId="dash-win"
                      className="absolute inset-0 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)]"
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 34,
                      }}
                    />
                  )}
                  <span className="relative">{l}</span>
                </button>
              ))}
            </div>
          </div>
          {urgent.length === 0 ? (
            <div className="grid place-items-center px-6 py-14 text-center">
              <span className="grid size-12 place-items-center rounded-xl bg-mk-emerald/15 text-mk-emerald">
                <CheckCheck className="size-6" />
              </span>
              <p className="mt-3 font-bold text-strong">{open.length ? "Tidak ada tugas di rentang ini" : "Semua tugas beres!"}</p>
              <p className="mt-1 text-sm text-subtle">{open.length ? "Perluas rentang deadline atau ubah filter." : "Nikmati waktu luangmu — atau tambahkan tugas baru."}</p>
            </div>
          ) : (
            <ul className="divide-y divide-line" aria-label="Tugas mendesak">
              <AnimatePresence initial={false}>
                {urgent.slice(0, 8).map((t, i) => {
                  const c = t.subject ? courseOf(t.subject) : null
                  const left = now ? timeLeft(t.deadline, now) : null
                  const rem = now ? nextReminder(t, cfg, now) : null
                  const p = progress(t)
                  return (
                    <motion.li
                      key={t.id}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{
                        duration: 0.35,
                        delay: i * 0.04,
                        ease: EASE,
                      }}
                    >
                      <button onClick={() => ws.openTask(t)} className="group flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/70 sm:gap-4 sm:px-5">
                        <span
                          aria-hidden
                          className="h-10 w-1 shrink-0 rounded-full"
                          style={{
                            background: c?.color ?? "var(--text-muted)",
                          }}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-strong">{t.title}</span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-subtle">
                            <span
                              className="font-semibold"
                              style={
                                c
                                  ? {
                                      color: `color-mix(in oklab, ${c.color} 75%, var(--text-strong))`,
                                    }
                                  : undefined
                              }
                            >
                              {c?.name ?? "Tanpa matkul"}
                            </span>
                            <LevelChip level={t.level} />
                            {rem && (
                              <span className="inline-flex items-center gap-1">
                                <AlarmClock className="size-3" /> {fmtDeadline(rem)}
                              </span>
                            )}
                          </span>
                          <span className="mt-2 flex items-center gap-2">
                            <ProgressBar value={p} className="flex-1" />
                            <span className="num w-8 text-right text-[11px] font-semibold text-body">{p}%</span>
                          </span>
                        </span>
                        <span className={cn("shrink-0 text-right text-xs", left?.late ? "text-mk-rose" : "text-body")}>
                          <span className="num block font-semibold">{fmtDeadline(t.deadline)}</span>
                          <span className={cn("mt-1 inline-block rounded-pill px-2 py-0.5 text-[10px] font-bold", left?.late ? "bg-mk-rose/12" : "bg-brand-soft text-brand dark:text-glow")}>
                            {left?.label ?? "…"}
                          </span>
                        </span>
                      </button>
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ul>
          )}
          <div className="border-t border-line p-3 text-center">
            <Link href="/tugas" className="text-xs font-semibold text-brand hover:underline dark:text-glow">
              Lihat semua tugas ({tasks.length}) →
            </Link>
          </div>
        </Reveal>

        <div className="flex min-w-0 flex-col gap-5">
          {/* ─────────── Donut ─────────── */}
          <Reveal delay={0.1} className="surface rounded-xl p-5">
            <h2 className="text-sm font-bold text-strong">Progres keseluruhan</h2>
            <div className="mt-4 flex items-center gap-5">
              <Donut ratio={ratio} />
              <ul className="space-y-2 text-xs">
                <Legend color="var(--mk-emerald)" label="Selesai" n={done} />
                <Legend color="var(--brand-primary)" label="Berjalan" n={open.length - late.length} />
                <Legend color="var(--mk-rose)" label="Terlambat" n={late.length} />
              </ul>
            </div>
          </Reveal>

          {/* ─────────── Bars per course ─────────── */}
          <Reveal delay={0.15} className="surface rounded-xl p-5">
            <h2 className="text-sm font-bold text-strong">Tugas aktif per mata kuliah</h2>
            {perCourse.length === 0 && none === 0 ? (
              <p className="mt-3 text-xs text-subtle">Belum ada tugas aktif.</p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {[
                  ...perCourse.map((x) => ({
                    key: x.c.key,
                    name: x.c.name,
                    color: x.c.color,
                    n: x.n,
                  })),
                  ...(none
                    ? [
                        {
                          key: "_none",
                          name: "Tanpa matkul",
                          color: "var(--text-muted)",
                          n: none,
                        },
                      ]
                    : []),
                ].map((x, i) => (
                  <li key={x.key} className="grid grid-cols-[7.5rem_minmax(0,1fr)_1.5rem] items-center gap-2 text-xs">
                    <span className="truncate font-semibold text-body">{x.name}</span>
                    <span className="h-2.5 overflow-hidden rounded-full bg-line">
                      <motion.span
                        className="block h-full rounded-full"
                        style={{ background: x.color }}
                        initial={{ width: 0 }}
                        whileInView={{ width: `${(x.n / maxBar) * 100}%` }}
                        viewport={{ once: true }}
                        transition={{
                          duration: 0.9,
                          delay: i * 0.06,
                          ease: EASE,
                        }}
                      />
                    </span>
                    <span className="num text-right font-semibold text-strong">{x.n}</span>
                  </li>
                ))}
              </ul>
            )}
          </Reveal>

          {/* ─────────── Notifications ─────────── */}
          <section id="notifikasi" className="scroll-mt-24" aria-label="Notifikasi">
            <Reveal delay={0.2} className="surface rounded-xl">
              <div className="flex items-center gap-2 border-b border-line p-4">
                <h2 className="flex-1 text-sm font-bold text-strong">
                  Notifikasi
                  {unread > 0 && <span className="num ml-2 rounded-pill bg-mk-rose px-1.5 py-0.5 text-[10px] font-bold text-white">{unread}</span>}
                </h2>
                {unread > 0 && (
                  <button onClick={notif.readAll} className="rounded-pill px-2 py-1 text-[11px] font-semibold text-brand hover:bg-brand-soft dark:text-glow">
                    Tandai dibaca
                  </button>
                )}
              </div>
              {notif.notifs.length === 0 ? (
                <p className="p-5 text-xs text-subtle">Belum ada notifikasi. Pengingat deadline akan muncul di sini.</p>
              ) : (
                <ul className="max-h-[26rem] overflow-y-auto">
                  <AnimatePresence initial={false}>
                    {notif.notifs.slice(0, 30).map((n) => (
                      <NotifRow key={n.id} n={n} onDelete={() => notif.remove(n)} />
                    ))}
                  </AnimatePresence>
                </ul>
              )}
            </Reveal>
          </section>
        </div>
      </div>
      {ws.elements}
    </>
  )
}

function NotifRow({ n, onDelete }: { n: Notif; onDelete: () => void }) {
  const [Icon, tone] = NOTIF_ICON[n.kind] ?? NOTIF_ICON.added
  return (
    <motion.li
      layout
      initial={{ opacity: 0, x: 10 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ ease: EASE }}
      className={cn("group flex items-start gap-3 border-b border-line px-4 py-3 last:border-b-0", !n.read && "bg-brand-soft/40")}
    >
      <span
        className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-md"
        style={{
          background: `color-mix(in oklab, var(--mk-${tone}) 15%, transparent)`,
          color: `var(--mk-${tone})`,
        }}
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className={cn("text-xs leading-relaxed", n.read ? "text-body" : "font-semibold text-strong")}>{n.message}</p>
        <p className="num mt-0.5 text-[10px] text-subtle">{fmtDeadline(new Date(n.createdAt).getTime())}</p>
      </div>
      <button
        onClick={onDelete}
        aria-label="Hapus notifikasi"
        className="grid size-7 shrink-0 place-items-center rounded-pill text-subtle opacity-100 transition-opacity hover:bg-muted hover:text-mk-rose sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
      >
        <Trash2 className="size-3.5" />
      </button>
    </motion.li>
  )
}

function Donut({ ratio }: { ratio: number }) {
  const R = 42
  const C = 2 * Math.PI * R
  return (
    <div className="relative size-28 shrink-0">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={R} fill="none" stroke="var(--border-glass)" strokeWidth="10" />
        <motion.circle
          cx="50"
          cy="50"
          r={R}
          fill="none"
          stroke="var(--mk-emerald)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={C}
          initial={{ strokeDashoffset: C }}
          whileInView={{ strokeDashoffset: C * (1 - ratio) }}
          viewport={{ once: true }}
          transition={{ duration: 1.2, ease: EASE }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="text-2xl font-bold text-strong">
            <CountUp to={Math.round(ratio * 100)} suffix="%" />
          </p>
          <p className="text-[10px] text-subtle">selesai</p>
        </div>
      </div>
    </div>
  )
}

function Legend({ color, label, n }: { color: string; label: string; n: number }) {
  return (
    <li className="flex items-center gap-2">
      <span className="size-2.5 rounded-full" style={{ background: color }} />
      <span className="w-20 text-body">{label}</span>
      <span className="num font-semibold text-strong">{n}</span>
    </li>
  )
}
