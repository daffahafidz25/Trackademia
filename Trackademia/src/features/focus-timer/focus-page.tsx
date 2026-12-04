"use client"

import { FocusAnalytics } from "@/features/focus-timer/analytics"

import { useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { BellRing, Brain, Coffee, Flame, Link2, Pause, PictureInPicture2, Play, RotateCcw, SkipForward, Sparkles, Timer } from "lucide-react"
import { Topbar } from "@/components/layout/app-shell"
import { useCourses } from "@/components/shared/courses"
import { HeaderSecondary, PageHeader } from "@/components/shared/page-header"
import { EASE, Reveal } from "@/components/shared/primitives"
import { useToast } from "@/components/shared/toast"
import { useSemester } from "@/components/shared/user"
import { useNow } from "@/hooks/use-now"
import { cn } from "@/lib/utils"
import { isDone } from "@/features/tasks/data"
import { useTasks } from "@/features/tasks/use-tasks"
import { PhaseSwitch, PopupSettings, fmtClock } from "./timer-ui"
import { isFocusPhase, labelOf, useFocusTimer, type Mode, type TimerCfg } from "./timer"

const MODES: [Mode, string, typeof Brain][] = [
  ["pomo", "Pomodoro", Brain],
  ["long", "Istirahat panjang", Coffee],
  ["custom", "Kustom", Sparkles],
]

/** WBS: Focus Timer — Pomodoro + durasi kustom, alarm, terhubung ke tugas, mini-player di semua halaman. */
export function FocusPage() {
  const sem = useSemester()
  const t = useFocusTimer()
  const toast = useToast()
  const { tasks } = useTasks()
  const { courseOf } = useCourses()
  const nowDate = useNow(60_000)
  const open = tasks.filter((x) => !isDone(x)).sort((a, b) => a.deadline - b.deadline)
  const focus = isFocusPhase(t.mode, t.phase)

  // stats from the local session log (client clock only)
  const today = nowDate ? new Date(nowDate).setHours(0, 0, 0, 0) : 0
  const weekStart = today - ((new Date(today || 0).getDay() + 6) % 7) * 864e5
  const todayLog = today ? t.log.filter((l) => l.at >= today) : []
  const weekMin = today ? t.log.filter((l) => l.at >= weekStart).reduce((a, l) => a + l.min, 0) : 0
  const streak = (() => {
    if (!today) return 0
    const has = (d: number) => t.log.some((l) => l.at >= d && l.at < d + 864e5)
    let d = has(today) ? today : today - 864e5 // today not done yet doesn't break the streak
    let n = 0
    while (has(d)) {
      n++
      d -= 864e5
    }
    return n
  })()

  const R = 140
  const C = 2 * Math.PI * R
  const pct = t.total ? 1 - t.left / t.total : 0

  const askNotif = async () => {
    try {
      const r = await Notification.requestPermission()
      toast(
        r === "granted"
          ? {
              tone: "success",
              title: "Notifikasi browser aktif",
              desc: "Kamu akan diberi tahu saat sesi selesai.",
            }
          : { tone: "info", title: "Izin notifikasi ditolak" }
      )
    } catch {
      toast({ tone: "info", title: "Browser ini tidak mendukung notifikasi" })
    }
  }

  return (
    <>
      <Topbar crumbs={["Academic Tracker", sem.label, "Focus Timer"]} search="Cari…" />
      <PageHeader
        eyebrow={sem.eyebrow}
        title="Focus Timer"
        accent="tetap chill."
        subtitle="Pomodoro, istirahat panjang, atau durasi bebas — timer tetap jalan walau kamu pindah halaman atau tab."
        actions={
          <HeaderSecondary onClick={() => (t.pip ? t.closePip() : void t.openPip())} aria-label={t.pip ? "Tutup pop-up" : "Buka pop-up timer sekarang"} aria-pressed={!!t.pip}>
            <PictureInPicture2 className="size-4" /> <span className="hidden sm:inline">{t.pip ? "Tutup pop-up" : "Buka pop-up"}</span>
          </HeaderSecondary>
        }
      />

      <FocusAnalytics />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Reveal y={30} className="glass relative overflow-hidden rounded-2xl px-4 py-8 sm:px-8">
          <div aria-hidden className="pointer-events-none absolute inset-0 grid-bg opacity-40" />
          <motion.div
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-1/2 size-[30rem] -translate-1/2 rounded-full blur-3xl"
            animate={{
              opacity: t.running ? [0.35, 0.6, 0.35] : 0.25,
              scale: t.running ? [1, 1.06, 1] : 1,
            }}
            transition={{
              duration: 4,
              repeat: t.running ? Infinity : 0,
              ease: "easeInOut",
            }}
            style={{
              background: `radial-gradient(closest-side, ${focus ? "var(--brand-primary)" : "var(--mk-emerald)"}, transparent)`,
            }}
          />

          {/* mode pills */}
          <div className="relative mx-auto flex w-fit max-w-full rounded-pill border border-line bg-[var(--bg-surface-solid)] p-1" role="radiogroup" aria-label="Mode timer">
            {MODES.map(([m, label, Icon]) => (
              <button
                key={m}
                role="radio"
                aria-checked={t.mode === m}
                onClick={() => t.setMode(m)}
                className={cn(
                  "relative flex items-center gap-1.5 rounded-pill px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors sm:px-4 sm:text-sm",
                  t.mode === m ? "text-white" : "text-body hover:text-strong"
                )}
              >
                {t.mode === m && (
                  <motion.span
                    layoutId="ft-mode"
                    className="absolute inset-0 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] shadow-[0_8px_20px_-10px_rgba(37,99,235,0.9)]"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                )}
                <Icon className="relative size-4" />
                <span className="relative">
                  {m === "long" ? (
                    <>
                      <span className="sm:hidden">Panjang</span>
                      <span className="hidden sm:inline">{label}</span>
                    </>
                  ) : (
                    label
                  )}
                </span>
              </button>
            ))}
          </div>
          <div className="relative mx-auto mt-3 max-w-xs">
            <PhaseSwitch />
          </div>

          {/* ring */}
          <div className="relative mx-auto mt-8 aspect-square w-full max-w-[320px]">
            <svg viewBox="0 0 320 320" className="absolute inset-0 -rotate-90" aria-hidden>
              <defs>
                <linearGradient id="ft-grad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor={focus ? "#1D4ED8" : "#059669"} />
                  <stop offset="100%" stopColor={focus ? "#38BDF8" : "#34D399"} />
                </linearGradient>
              </defs>
              <circle cx="160" cy="160" r={R} fill="none" stroke="var(--border-glass)" strokeWidth="12" />
              <circle
                cx="160"
                cy="160"
                r={R}
                fill="none"
                stroke="url(#ft-grad)"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={C}
                strokeDashoffset={C * (1 - pct)}
                className="transition-[stroke-dashoffset] duration-300 ease-linear"
                style={{
                  filter: "drop-shadow(0 0 10px color-mix(in oklab, var(--brand-glow) 60%, transparent))",
                }}
              />
            </svg>
            <div className="absolute inset-0 grid place-items-center text-center">
              <div>
                <AnimatePresence mode="wait">
                  <motion.p
                    key={`${t.mode}-${t.phase}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className={cn("text-xs font-bold tracking-[0.18em] uppercase", focus ? "text-brand dark:text-glow" : "text-mk-emerald")}
                  >
                    {labelOf(t.mode, t.phase)}
                  </motion.p>
                </AnimatePresence>
                <p className="num mt-2 text-6xl font-semibold tracking-tight text-strong sm:text-7xl" role="timer" aria-live="off" aria-label={`Sisa waktu ${fmtClock(t.left)}`}>
                  {fmtClock(t.left)}
                </p>
                <p className="mt-2 text-xs text-subtle">{t.running ? "Sedang berjalan" : t.active ? "Dijeda" : `${Math.round(t.total / 60)} menit`}</p>
              </div>
            </div>
          </div>

          {/* controls */}
          <div className="relative mt-8 flex items-center justify-center gap-3">
            <motion.button
              whileTap={{ scale: 0.88, rotate: -120 }}
              onClick={t.reset}
              aria-label="Reset timer"
              className="grid size-12 place-items-center rounded-pill border border-line bg-[var(--bg-surface-solid)] text-body hover:text-strong"
            >
              <RotateCcw className="size-5" />
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.92 }}
              onClick={t.toggle}
              aria-label={t.running ? "Jeda timer" : "Mulai timer"}
              className="flex h-16 min-w-40 items-center justify-center gap-2 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] px-8 text-base font-bold text-white shadow-[0_18px_40px_-14px_rgba(37,99,235,0.95)]"
            >
              {t.running ? <Pause className="size-5" /> : <Play className="size-5" />}
              {t.running ? "Jeda" : t.active ? "Lanjut" : "Mulai"}
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.88 }}
              onClick={t.skip}
              aria-label={t.mode === "pomo" ? (t.phase === "focus" ? "Lewati ke istirahat" : "Lewati ke fokus") : "Ulangi sesi"}
              title="Lewati"
              className="grid size-12 place-items-center rounded-pill border border-line bg-[var(--bg-surface-solid)] text-body hover:text-strong"
            >
              <SkipForward className="size-5" />
            </motion.button>
          </div>

          {/* linked task */}
          <div className="relative mx-auto mt-7 max-w-md">
            <label htmlFor="ft-task" className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-subtle">
              <Link2 className="size-3.5" /> Sedang mengerjakan
            </label>
            <select
              id="ft-task"
              value={t.linked?.id ?? ""}
              disabled={t.active}
              onChange={(e) => {
                const task = open.find((x) => x.id === e.target.value)
                t.link(task ? { id: task.id, title: task.title, course: task.subject ? courseOf(task.subject).name : undefined } : null)
              }}
              className="h-11 w-full rounded-pill border border-line bg-[var(--bg-surface-solid)] px-4 text-sm font-semibold text-strong outline-none focus:border-brand"
            >
              <option value="">Tanpa tugas — fokus bebas</option>
              {t.linked && !open.some(x => x.id === t.linked?.id) && <option value={t.linked.id}>{t.linked.title}</option>}
              {open.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.title}
                  {x.subject ? ` · ${courseOf(x.subject).name}` : ""}
                </option>
              ))}
            </select>
          </div>
        </Reveal>

        <div className="flex flex-col gap-5">
          <Reveal delay={0.1} className="surface rounded-xl p-5">
            <h2 className="text-sm font-bold text-strong">Hari ini</h2>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {(
                [
                  [Timer, todayLog.length, "sesi"],
                  [Brain, todayLog.reduce((a, l) => a + l.min, 0), "menit"],
                  [Flame, streak, "hari beruntun"],
                ] as const
              ).map(([Icon, v, l]) => (
                <div key={l} className="rounded-lg border border-line bg-[var(--bg-surface-solid)] p-3 text-center">
                  <Icon className="mx-auto size-4 text-brand dark:text-glow" />
                  <p className="num mt-1.5 text-2xl font-semibold text-strong">{v}</p>
                  <p className="text-[11px] text-subtle">{l}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-body">
              Minggu ini:{" "}
              <span className="num font-semibold text-strong">
                {Math.floor(weekMin / 60)}j {weekMin % 60}m
              </span>{" "}
              fokus.
            </p>
          </Reveal>

          <Reveal delay={0.12} className="surface rounded-xl p-5">
            <h2 className="mb-3 text-sm font-bold text-strong">Pop-up & suara</h2>
            <PopupSettings />
          </Reveal>

          <Reveal delay={0.15} className="surface rounded-xl p-5">
            <h2 className="text-sm font-bold text-strong">Durasi (menit)</h2>
            <p className="mt-0.5 text-[11px] text-subtle">{t.active ? "Reset timer dulu untuk mengubah durasi sesi berjalan." : "Tersimpan di perangkat ini."}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {(
                [
                  ["focus", "Fokus"],
                  ["break", "Istirahat"],
                  ["long", "Istirahat panjang"],
                  ["custom", "Kustom"],
                ] as [keyof TimerCfg, string][]
              ).map(([k, l]) => (
                <DurationField key={k} label={l} value={t.cfg[k]} onCommit={(v) => t.setCfg({ [k]: v })} />
              ))}
            </div>
          </Reveal>

          <Reveal delay={0.2} className="surface rounded-xl p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-strong">Riwayat sesi</h2>
              <button onClick={() => void askNotif()} className="flex items-center gap-1 rounded-pill px-2 py-1 text-[11px] font-semibold text-brand hover:bg-brand-soft dark:text-glow">
                <BellRing className="size-3.5" /> Notifikasi browser
              </button>
            </div>
            {t.log.length === 0 ? (
              <p className="mt-3 text-xs text-subtle">Belum ada sesi fokus selesai. Mulai satu sekarang!</p>
            ) : (
              <ul className="mt-3 space-y-1.5">
                {t.log
                  .slice(-5)
                  .reverse()
                  .map((l) => (
                    <motion.li
                      key={l.at}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ ease: EASE }}
                      className="flex items-center gap-2.5 rounded-lg border border-line px-3 py-2"
                    >
                      <span className="grid size-7 place-items-center rounded-md bg-brand-soft text-brand dark:text-glow">
                        <Brain className="size-3.5" />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-xs font-semibold text-strong">{l.task ?? "Fokus bebas"}</span>
                      <span className="num text-[11px] text-subtle">{l.min}m</span>
                    </motion.li>
                  ))}
              </ul>
            )}
          </Reveal>
        </div>
      </div>
    </>
  )
}

function DurationField({ label, value, onCommit }: { label: string; value: number; onCommit: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft !== null && +draft > 0) onCommit(+draft)
    setDraft(null)
  }
  return (
    <label className="rounded-lg border border-line bg-[var(--bg-surface-solid)] px-3 py-2">
      <span className="block text-[11px] font-semibold text-subtle">{label}</span>
      <input
        type="number"
        min={1}
        max={180}
        value={draft ?? value}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && commit()}
        className="num w-full bg-transparent text-lg font-semibold text-strong outline-none"
      />
    </label>
  )
}
