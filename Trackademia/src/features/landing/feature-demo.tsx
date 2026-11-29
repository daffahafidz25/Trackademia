"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import {
  AnimatePresence,
  animate,
  motion,
  useInView,
  useMotionValue,
  useSpring,
  useTransform,
} from "motion/react"
import {
  Bell,
  CalendarDays,
  CalendarCheck2,
  Check,
  CheckCircle2,
  FileText,
  Folder,
  FolderOpen,
  Gauge,
  LayoutDashboard,
  ListTodo,
  Pause,
  RefreshCw,
  Sparkles,
  Timer,
  UploadCloud,
  type LucideIcon,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { EASE, SubjectChip, type SubjectKey } from "@/components/shared/primitives"

type SceneKey = "tugas" | "kalender" | "timer" | "file" | "wrapped"
const SCENES: { key: SceneKey; label: string; icon: LucideIcon }[] = [
  { key: "tugas", label: "Task Tracker", icon: ListTodo },
  { key: "kalender", label: "Kalender", icon: CalendarDays },
  { key: "timer", label: "Focus Timer", icon: Timer },
  { key: "file", label: "My File", icon: FolderOpen },
  { key: "wrapped", label: "Wrapped", icon: Sparkles },
]
const DURATION = 6500

/* ───────────── floating feature popups (WBS: popup fitur di hero) ───────────── */
const POPUPS: Record<SceneKey, { left: Popup; right: Popup }> = {
  tugas: {
    left: { icon: Bell, title: "Reminder H-1", sub: "Laporan Praktikum Fisika", tone: "amber" },
    right: { icon: CheckCircle2, title: "Progress 100%", sub: "Tugas 3 Kalkulus · Done", tone: "emerald" },
  },
  kalender: {
    left: { icon: RefreshCw, title: "Sinkron 2 arah", sub: "Google Calendar terhubung", tone: "sky" },
    right: { icon: CalendarCheck2, title: "Deadline ditambahkan", sub: "Jum, 23:59 · Basis Data", tone: "cobalt" },
  },
  timer: {
    left: { icon: Timer, title: "Mini-player aktif", sub: "18:42 tersisa · tab judul", tone: "cobalt" },
    right: { icon: Gauge, title: "+25 menit fokus", sub: "Tercatat ke TI Kalkulus", tone: "violet" },
  },
  file: {
    left: { icon: Folder, title: "Auto-folder Drive", sub: "Academic Tracker / Sem 3", tone: "teal" },
    right: { icon: FileText, title: "Ditandai: Soal Ujian", sub: "UTS-BasDat-2025.pdf", tone: "indigo" },
  },
  wrapped: {
    left: { icon: Sparkles, title: "Persona kamu", sub: "The Night Owl Strategist", tone: "violet" },
    right: { icon: CheckCircle2, title: "94% tepat waktu", sub: "Naik 12% dari semester lalu", tone: "emerald" },
  },
}
type Popup = { icon: LucideIcon; title: string; sub: string; tone: string }

function PopupCard({ p, side }: { p: Popup; side: "left" | "right" }) {
  const Icon = p.icon
  return (
    <motion.div
      initial={{ opacity: 0, x: side === "left" ? 30 : -30, y: 10, scale: 0.9, filter: "blur(8px)" }}
      animate={{ opacity: 1, x: 0, y: 0, scale: 1, filter: "blur(0px)" }}
      exit={{ opacity: 0, y: -14, scale: 0.94, filter: "blur(6px)" }}
      transition={{ type: "spring", stiffness: 220, damping: 22, delay: side === "left" ? 0.35 : 0.9 }}
      className="glass flex w-60 items-center gap-3 rounded-lg p-3 pr-4 shadow-[var(--shadow-pop)]"
    >
      <span
        className="grid size-10 shrink-0 place-items-center rounded-md text-white"
        style={{
          background: `linear-gradient(135deg, var(--mk-${p.tone}), color-mix(in oklab, var(--mk-${p.tone}) 60%, white))`,
          boxShadow: `0 8px 20px -8px var(--mk-${p.tone})`,
        }}
      >
        <Icon className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-bold text-strong">{p.title}</span>
        <span className="block truncate text-xs text-subtle">{p.sub}</span>
      </span>
    </motion.div>
  )
}

/* ───────────────────────────── Main demo window ───────────────────────────── */
export function FeatureDemo({ start }: { start: boolean }) {
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const inView = useInView(wrapRef, { amount: 0.25 })
  const running = start && inView && !paused

  // tilt follows pointer
  const rx = useSpring(0, { stiffness: 120, damping: 20 })
  const ry = useSpring(0, { stiffness: 120, damping: 20 })

  useEffect(() => {
    if (!running) return
    const id = setTimeout(() => setActive((a) => (a + 1) % SCENES.length), DURATION)
    return () => clearTimeout(id)
  }, [active, running])

  const scene = SCENES[active].key

  return (
    <div ref={wrapRef} className="relative mx-auto w-full max-w-5xl">
      {/* tabs */}
      <div className="mb-6 flex justify-center">
        <div
          role="tablist"
          aria-label="Demo fitur Trackademia"
          className="glass relative flex max-w-full gap-1 overflow-x-auto rounded-pill p-1.5 [scrollbar-width:none]"
        >
          {SCENES.map((s, i) => {
            const Icon = s.icon
            const isActive = i === active
            return (
              <button
                key={s.key}
                role="tab"
                aria-selected={isActive}
                onClick={() => setActive(i)}
                className={cn(
                  "relative flex shrink-0 items-center gap-2 rounded-pill px-3.5 py-2 text-[13px] font-semibold transition-colors duration-300 sm:px-4",
                  isActive ? "text-white" : "text-body hover:text-strong"
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="demo-tab"
                    className="absolute inset-0 overflow-hidden rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] shadow-[0_8px_24px_-8px_rgba(37,99,235,0.8)]"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  >
                    <motion.span
                      key={`${active}-${running}`}
                      className="absolute inset-y-0 left-0 bg-white/20"
                      initial={{ width: "0%" }}
                      animate={{ width: running ? "100%" : "0%" }}
                      transition={{ duration: running ? DURATION / 1000 : 0.2, ease: "linear" }}
                    />
                  </motion.span>
                )}
                <Icon className="relative size-4" />
                <span className="relative hidden sm:inline">{s.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* window + popups */}
      <div className="relative" style={{ perspective: 1600 }}>
        {/* popups — desktop only */}
        <div className="pointer-events-none absolute top-[18%] -left-24 z-30 hidden xl:block">
          <AnimatePresence mode="wait">
            <motion.div key={scene + "l"} className="animate-float">
              <PopupCard p={POPUPS[scene].left} side="left" />
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="pointer-events-none absolute -right-24 bottom-[16%] z-30 hidden xl:block">
          <AnimatePresence mode="wait">
            <motion.div key={scene + "r"} className="animate-float [animation-delay:-3s]">
              <PopupCard p={POPUPS[scene].right} side="right" />
            </motion.div>
          </AnimatePresence>
        </div>

        <motion.div
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            ry.set(((e.clientX - r.left) / r.width - 0.5) * 6)
            rx.set(-((e.clientY - r.top) / r.height - 0.5) * 6)
          }}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => {
            rx.set(0)
            ry.set(0)
            setPaused(false)
          }}
          style={{ rotateX: rx, rotateY: ry, transformStyle: "preserve-3d" }}
          className="glass relative overflow-hidden rounded-xl p-1.5 shadow-[var(--shadow-pop)]"
        >
          {/* glow edge */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-10 -top-px h-px bg-[linear-gradient(90deg,transparent,var(--brand-glow),transparent)]"
          />
          <div className="surface overflow-hidden rounded-[22px]">
            {/* window chrome */}
            <div className="flex items-center gap-3 border-b border-line px-4 py-3">
              <div className="flex gap-1.5">
                <span className="size-2.5 rounded-full bg-[#ff5f57]" />
                <span className="size-2.5 rounded-full bg-[#febc2e]" />
                <span className="size-2.5 rounded-full bg-[#28c840]" />
              </div>
              <div className="mx-auto flex items-center gap-2 rounded-pill bg-muted px-3 py-1 text-[11px] text-subtle">
                <span className="size-1.5 rounded-full bg-mk-emerald" />
                app.trackademia.id/<span className="font-semibold text-body">{scene}</span>
              </div>
              <span className="hidden items-center gap-1.5 text-[11px] font-semibold text-subtle sm:flex">
                {paused ? <Pause className="size-3" /> : <span className="size-1.5 animate-pulse rounded-full bg-glow" />}
                {paused ? "Dijeda" : "Live demo"}
              </span>
            </div>

            <div className="flex h-[420px] sm:h-[440px]">
              {/* mini sidebar */}
              <div className="hidden w-16 flex-col items-center gap-2 border-r border-line py-4 sm:flex">
                {[LayoutDashboard, ...SCENES.map((s) => s.icon)].map((Icon, i) => {
                  const isActive = i - 1 === active
                  return (
                    <button
                      key={i}
                      aria-label={i === 0 ? "Dashboard" : SCENES[i - 1].label}
                      onClick={() => i > 0 && setActive(i - 1)}
                      className={cn(
                        "relative grid size-10 place-items-center rounded-md transition-colors",
                        isActive ? "text-brand dark:text-glow" : "text-subtle hover:text-strong"
                      )}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="demo-side"
                          className="absolute inset-0 rounded-md bg-brand-soft"
                          transition={{ type: "spring", stiffness: 380, damping: 32 }}
                        />
                      )}
                      <Icon className="relative size-[18px]" />
                    </button>
                  )
                })}
              </div>

              <div className="relative flex-1 overflow-hidden p-4 sm:p-6">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={scene}
                    initial={{ opacity: 0, y: 16, filter: "blur(8px)" }}
                    animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                    exit={{ opacity: 0, y: -10, filter: "blur(6px)" }}
                    transition={{ duration: 0.5, ease: EASE }}
                    className="h-full"
                  >
                    {scene === "tugas" && <TasksScene />}
                    {scene === "kalender" && <CalendarScene />}
                    {scene === "timer" && <TimerScene />}
                    {scene === "file" && <FileScene />}
                    {scene === "wrapped" && <WrappedScene />}
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </motion.div>

        {/* reflection glow under the window */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-[10%] -bottom-16 -z-10 h-40 rounded-full opacity-70 blur-3xl"
          style={{ background: "radial-gradient(closest-side, color-mix(in oklab, var(--brand-primary) 55%, transparent), transparent)" }}
        />
      </div>
    </div>
  )
}

/* ───────────────────────────── helpers ───────────────────────────── */
function SceneHeader({ title, sub, right }: { title: string; sub: string; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div>
        <h3 className="text-lg font-bold tracking-tight text-strong">{title}</h3>
        <p className="text-xs text-subtle">{sub}</p>
      </div>
      {right}
    </div>
  )
}

function useStep(max: number, every: number, startDelay = 400) {
  const [step, setStep] = useState(0)
  useEffect(() => {
    let i = 0
    let iv: ReturnType<typeof setInterval> | undefined
    const t = setTimeout(() => {
      iv = setInterval(() => {
        i = Math.min(i + 1, max)
        setStep(i)
        if (i >= max && iv) clearInterval(iv)
      }, every)
    }, startDelay)
    return () => {
      clearTimeout(t)
      if (iv) clearInterval(iv)
    }
  }, [max, every, startDelay])
  return step
}

function Counter({ to, duration = 1.4, suffix = "", className }: { to: number; duration?: number; suffix?: string; className?: string }) {
  const mv = useMotionValue(0)
  const txt = useTransform(mv, (v) => Math.round(v) + suffix)
  useEffect(() => {
    const c = animate(mv, to, { duration, ease: EASE })
    return () => c.stop()
  }, [mv, to, duration])
  return <motion.span className={cn("num", className)}>{txt}</motion.span>
}

/* ───────────────────────────── Scene: Tugas ───────────────────────────── */
const SUBTASKS = ["Cari referensi", "Kerjakan soal 1–5", "Revisi & cek ulang"]
function TasksScene() {
  const step = useStep(SUBTASKS.length, 950, 700)
  const pct = Math.round((step / SUBTASKS.length) * 100)
  const status = pct === 0 ? "Not started" : pct === 100 ? "Done" : "In progress"
  const filters = ["Semua", "Kalkulus", "Deadline terdekat", "Hard"]
  const filterIdx = step >= 1 ? 2 : 0

  const rows: { t: string; s: SubjectKey; d: string; lvl: "Easy" | "Medium" | "Hard" }[] = [
    { t: "Laporan Praktikum 4", s: "fisika", d: "H-1", lvl: "Medium" },
    { t: "Query JOIN & Subquery", s: "basdat", d: "H-3", lvl: "Hard" },
    { t: "Lab 08 — OOP", s: "ddp", d: "H-5", lvl: "Easy" },
  ]

  return (
    <div className="grid h-full gap-4 md:grid-cols-[1.25fr_1fr]">
      <div className="flex min-w-0 flex-col">
        <SceneHeader title="Daftar Tugas" sub="7 aktif · 2 deadline minggu ini" />
        <div className="mb-3 flex flex-wrap gap-1.5">
          {filters.map((f, i) => (
            <span
              key={f}
              className={cn(
                "relative rounded-pill px-2.5 py-1 text-[11px] font-semibold transition-colors",
                i === filterIdx ? "text-white" : "bg-muted text-body"
              )}
            >
              {i === filterIdx && (
                <motion.span layoutId="task-filter" className="absolute inset-0 rounded-pill bg-brand" transition={{ type: "spring", stiffness: 400, damping: 30 }} />
              )}
              <span className="relative">{f}</span>
            </span>
          ))}
        </div>

        {/* focal task */}
        <motion.div
          layout
          className="mb-2 rounded-lg border border-brand/30 bg-brand-soft/60 p-3.5 dark:bg-brand-soft/40"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-strong">Tugas 3 — Integral Parsial</p>
              <div className="mt-1 flex items-center gap-2">
                <SubjectChip s="kalkulus" />
                <span className="num text-[11px] text-subtle">Besok, 23:59</span>
              </div>
            </div>
            <motion.span
              key={status}
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className={cn(
                "shrink-0 rounded-pill px-2 py-0.5 text-[10px] font-bold uppercase",
                status === "Done" ? "bg-mk-emerald/15 text-mk-emerald" : status === "In progress" ? "bg-mk-amber/15 text-mk-amber" : "bg-muted text-subtle"
              )}
            >
              {status}
            </motion.span>
          </div>
          <div className="flex items-center gap-3">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
              <motion.div
                className="h-full rounded-full bg-[linear-gradient(90deg,#2563EB,#38BDF8)]"
                animate={{ width: `${pct}%` }}
                transition={{ type: "spring", stiffness: 120, damping: 20 }}
              />
            </div>
            <span className="num w-9 text-right text-xs font-semibold text-strong">{pct}%</span>
          </div>
        </motion.div>

        <div className="space-y-1.5">
          {rows.map((r, i) => (
            <motion.div
              key={r.t}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.15 + i * 0.08, ease: EASE }}
              className="flex items-center gap-3 rounded-md px-2 py-2 hover:bg-muted"
            >
              <span className="size-4 shrink-0 rounded-[5px] border-2 border-line" />
              <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-strong">{r.t}</span>
              <SubjectChip s={r.s} className="hidden sm:inline-flex" />
              <span className="num w-8 text-right text-[11px] text-subtle">{r.d}</span>
            </motion.div>
          ))}
        </div>
      </div>

      <div className="hidden flex-col rounded-lg border border-line p-4 md:flex">
        <p className="mb-1 text-xs font-semibold tracking-wide text-subtle uppercase">Subtugas</p>
        <p className="mb-4 text-sm font-bold text-strong">Integral Parsial</p>
        <div className="space-y-2.5">
          {SUBTASKS.map((s, i) => {
            const done = i < step
            return (
              <div key={s} className="flex items-center gap-3">
                <motion.span
                  animate={done ? { scale: [1, 1.25, 1], backgroundColor: "var(--brand-primary)" } : { backgroundColor: "rgba(0,0,0,0)" }}
                  transition={{ duration: 0.4 }}
                  className={cn("grid size-5 place-items-center rounded-[6px] border-2", done ? "border-brand" : "border-line")}
                >
                  <AnimatePresence>
                    {done && (
                      <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}>
                        <Check className="size-3 text-white" strokeWidth={3.5} />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.span>
                <span className={cn("text-[13px] transition-all duration-500", done ? "text-subtle line-through" : "text-strong")}>{s}</span>
              </div>
            )
          })}
        </div>
        <div className="mt-auto rounded-md bg-muted p-3">
          <p className="text-[11px] text-subtle">Lampiran</p>
          <div className="mt-1.5 flex items-center gap-2 text-[12px] font-medium text-strong">
            <FileText className="size-4 text-mk-rose" /> Modul-Integral.pdf
          </div>
        </div>
      </div>
    </div>
  )
}

/* ───────────────────────────── Scene: Kalender ───────────────────────────── */
const DAYS = ["Sen", "Sel", "Rab", "Kam", "Jum"]
const BLOCKS: { d: number; top: number; h: number; s: SubjectKey; t: string }[] = [
  { d: 0, top: 6, h: 22, s: "kalkulus", t: "Kalkulus" },
  { d: 0, top: 52, h: 20, s: "english", t: "B. Inggris" },
  { d: 1, top: 18, h: 26, s: "ddp", t: "DDP 1" },
  { d: 2, top: 4, h: 18, s: "matdis", t: "Matdis" },
  { d: 2, top: 44, h: 24, s: "basdat", t: "Basis Data" },
  { d: 3, top: 26, h: 22, s: "fisika", t: "Fisika" },
  { d: 4, top: 10, h: 18, s: "statistik", t: "Statistika" },
]
function CalendarScene() {
  const step = useStep(3, 1100, 500)
  return (
    <div className="flex h-full flex-col">
      <SceneHeader
        title="Jadwal Minggu Ini"
        sub="18–22 Nov 2026 · Semester Gasal"
        right={
          <motion.span
            className={cn(
              "flex items-center gap-1.5 rounded-pill px-2.5 py-1 text-[11px] font-semibold",
              step >= 2 ? "bg-mk-emerald/15 text-mk-emerald" : "bg-muted text-body"
            )}
          >
            <motion.span animate={step === 1 ? { rotate: 360 } : {}} transition={{ repeat: step === 1 ? Infinity : 0, duration: 0.8, ease: "linear" }}>
              {step >= 2 ? <Check className="size-3.5" /> : <RefreshCw className="size-3.5" />}
            </motion.span>
            {step >= 2 ? "Tersinkron" : step === 1 ? "Menyinkron…" : "Google Calendar"}
          </motion.span>
        }
      />
      <div className="grid flex-1 grid-cols-5 gap-2">
        {DAYS.map((d, di) => (
          <div key={d} className="flex flex-col">
            <div className="mb-2 text-center">
              <p className="text-[11px] font-semibold text-subtle">{d}</p>
              <p className={cn("num text-sm font-bold", di === 3 ? "text-brand dark:text-glow" : "text-strong")}>{18 + di}</p>
            </div>
            <div className="relative flex-1 rounded-md bg-muted/70">
              {BLOCKS.filter((b) => b.d === di).map((b, i) => (
                <motion.div
                  key={b.t}
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.1 + (di + i) * 0.06, ease: EASE }}
                  className="absolute inset-x-1 overflow-hidden rounded-[7px] p-1.5"
                  style={{
                    top: `${b.top}%`,
                    height: `${b.h}%`,
                    background: `color-mix(in oklab, var(--mk-${mkOf(b.s)}) 16%, var(--bg-surface-solid))`,
                    borderLeft: `3px solid var(--mk-${mkOf(b.s)})`,
                  }}
                >
                  <p className="truncate text-[10px] font-bold text-strong">{b.t}</p>
                  <p className="num hidden text-[9px] text-subtle sm:block">{String(7 + Math.round(b.top / 9)).padStart(2, "0")}:00</p>
                </motion.div>
              ))}
              {di === 4 && (
                <AnimatePresence>
                  {step >= 1 && (
                    <motion.div
                      initial={{ opacity: 0, y: -40, scale: 1.1 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ type: "spring", stiffness: 260, damping: 18 }}
                      className="absolute inset-x-1 top-[62%] h-[26%] rounded-[7px] bg-[linear-gradient(135deg,#1D4ED8,#38BDF8)] p-1.5 text-white shadow-[0_10px_24px_-8px_rgba(37,99,235,0.9)]"
                    >
                      <p className="truncate text-[10px] font-bold">Deadline</p>
                      <p className="truncate text-[9px] opacity-90">Basis Data</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              )}
            </div>
          </div>
        ))}
      </div>
      <AnimatePresence>
        {step >= 2 && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-3 flex items-center gap-2 rounded-md border border-line bg-muted px-3 py-2 text-[12px] text-body"
          >
            <CalendarCheck2 className="size-4 text-mk-emerald" />
            <span>
              <b className="text-strong">Deadline Basis Data</b> otomatis muncul di Google Calendar kamu.
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
function mkOf(s: SubjectKey) {
  const map: Record<SubjectKey, string> = {
    kalkulus: "cobalt",
    basdat: "teal",
    ddp: "violet",
    fisika: "amber",
    matdis: "indigo",
    psikologi: "rose",
    statistik: "sky",
    english: "emerald",
  }
  return map[s]
}

/* ───────────────────────────── Scene: Focus Timer ───────────────────────────── */
function TimerScene() {
  const total = 25 * 60
  const [left, setLeft] = useState(total)
  useEffect(() => {
    const id = setInterval(() => setLeft((l) => Math.max(l - 7, total - 6 * 60 - 18)), 60)
    return () => clearInterval(id)
  }, [total])
  const mm = String(Math.floor(left / 60)).padStart(2, "0")
  const ss = String(left % 60).padStart(2, "0")
  const pct = 1 - left / total
  const R = 88
  const C = 2 * Math.PI * R
  const modes = ["Pomodoro", "Short", "Long", "Custom"]
  return (
    <div className="grid h-full items-center gap-6 md:grid-cols-[1fr_1fr]">
      <div className="flex flex-col items-center">
        <div className="mb-5 flex gap-1 rounded-pill bg-muted p-1">
          {modes.map((m, i) => (
            <span key={m} className={cn("relative rounded-pill px-3 py-1 text-[11px] font-semibold", i === 0 ? "text-white" : "text-body")}>
              {i === 0 && <span className="absolute inset-0 rounded-pill bg-brand" />}
              <span className="relative">{m}</span>
            </span>
          ))}
        </div>
        <div className="relative grid size-52 place-items-center">
          <svg viewBox="0 0 200 200" className="absolute inset-0 -rotate-90">
            <circle cx="100" cy="100" r={R} fill="none" stroke="var(--border-glass)" strokeWidth="10" />
            <motion.circle
              cx="100"
              cy="100"
              r={R}
              fill="none"
              stroke="url(#tg)"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={C}
              animate={{ strokeDashoffset: C * (1 - pct) }}
              transition={{ ease: "linear", duration: 0.06 }}
            />
            <defs>
              <linearGradient id="tg" x1="0" x2="1">
                <stop offset="0%" stopColor="#1D4ED8" />
                <stop offset="100%" stopColor="#38BDF8" />
              </linearGradient>
            </defs>
          </svg>
          <div className="absolute inset-6 rounded-full bg-[radial-gradient(circle,color-mix(in_oklab,var(--brand-glow)_18%,transparent),transparent_70%)]" />
          <div className="relative text-center">
            <p className="num text-5xl font-semibold tracking-tight text-strong">
              {mm}:{ss}
            </p>
            <p className="mt-1 text-[11px] font-semibold tracking-widest text-subtle uppercase">Fokus</p>
          </div>
        </div>
      </div>
      <div className="hidden flex-col gap-3 md:flex">
        <div className="rounded-lg border border-line p-4">
          <p className="text-[11px] font-semibold tracking-wide text-subtle uppercase">Sedang dikerjakan</p>
          <p className="mt-1 text-sm font-bold text-strong">Mengerjakan TI Kalkulus</p>
          <SubjectChip s="kalkulus" className="mt-2" />
        </div>
        <div className="rounded-lg border border-line p-4">
          <p className="mb-3 text-[11px] font-semibold tracking-wide text-subtle uppercase">Fokus minggu ini</p>
          <div className="flex h-20 items-end gap-2">
            {[38, 62, 45, 80, 54, 92, 30].map((h, i) => (
              <motion.div
                key={i}
                className="flex-1 rounded-t-[5px] bg-[linear-gradient(180deg,#38BDF8,#2563EB)]"
                initial={{ height: 0 }}
                animate={{ height: `${h}%` }}
                transition={{ delay: 0.2 + i * 0.06, duration: 0.7, ease: EASE }}
                style={{ opacity: i === 5 ? 1 : 0.55 }}
              />
            ))}
          </div>
          <p className="num mt-2 text-xs text-subtle">
            Total <b className="text-strong">14j 20m</b>
          </p>
        </div>
      </div>
    </div>
  )
}

/* ───────────────────────────── Scene: My File ───────────────────────────── */
function FileScene() {
  const [pct, setPct] = useState(0)
  useEffect(() => {
    const c = animate(0, 100, { duration: 2.2, delay: 0.5, ease: [0.4, 0, 0.2, 1], onUpdate: (v) => setPct(Math.round(v)) })
    return () => c.stop()
  }, [])
  const files = [
    { n: "Materi-Normalisasi.pdf", tag: "Materi", c: "sky" },
    { n: "Kuis-2-ERD.docx", tag: "Kuis", c: "amber" },
    { n: "Catatan-SQL.md", tag: "Catatan", c: "emerald" },
    { n: "Ref-Elmasri.pdf", tag: "Referensi", c: "violet" },
  ]
  return (
    <div className="grid h-full gap-4 md:grid-cols-[180px_1fr]">
      <div className="hidden flex-col gap-1 rounded-lg border border-line p-3 text-[12px] md:flex">
        <p className="mb-1 px-2 text-[11px] font-semibold tracking-wide text-subtle uppercase">Google Drive</p>
        {[
          { n: "Academic Tracker", d: 0 },
          { n: "Semester 3", d: 1 },
          { n: "Basis Data", d: 2, a: true },
          { n: "Kalkulus", d: 2 },
          { n: "DDP 1", d: 2 },
        ].map((f, i) => (
          <motion.div
            key={f.n}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.1 + i * 0.07 }}
            className={cn("flex items-center gap-2 rounded-md px-2 py-1.5", f.a ? "bg-brand-soft font-semibold text-strong" : "text-body")}
            style={{ paddingLeft: 8 + f.d * 12 }}
          >
            {f.a ? <FolderOpen className="size-4 text-brand dark:text-glow" /> : <Folder className="size-4 text-subtle" />}
            {f.n}
          </motion.div>
        ))}
      </div>
      <div className="flex min-w-0 flex-col">
        <SceneHeader title="Basis Data" sub="Semester 3 · 12 file" />
        <div className="mb-3 rounded-lg border border-dashed border-brand/40 bg-brand-soft/40 p-3.5">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-md bg-brand text-white">
              <UploadCloud className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-[13px] font-semibold text-strong">UTS-BasDat-2025.pdf</p>
                <span className="num text-xs font-semibold text-strong">{pct}%</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
                <div className="h-full rounded-full bg-[linear-gradient(90deg,#2563EB,#38BDF8)]" style={{ width: `${pct}%` }} />
              </div>
              <div className="mt-2 flex gap-1.5">
                <span className="rounded-pill bg-mk-indigo/15 px-2 py-0.5 text-[10px] font-bold text-mk-indigo dark:text-[#a5b4fc]">Soal Ujian</span>
                <SubjectChip s="basdat" />
              </div>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {files.map((f, i) => (
            <motion.div
              key={f.n}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25 + i * 0.08, ease: EASE }}
              className="flex items-center gap-2.5 rounded-md border border-line p-2.5"
            >
              <FileText className="size-5 shrink-0" style={{ color: `var(--mk-${f.c})` }} />
              <div className="min-w-0">
                <p className="truncate text-[12px] font-semibold text-strong">{f.n}</p>
                <p className="text-[10px] text-subtle">{f.tag}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ───────────────────────────── Scene: Wrapped ───────────────────────────── */
function WrappedScene() {
  const step = useStep(3, 1300, 200)
  return (
    <div className="grid h-full items-center gap-6 md:grid-cols-[220px_1fr]">
      <div className="relative mx-auto aspect-[9/16] h-full max-h-[360px] overflow-hidden rounded-xl bg-[linear-gradient(160deg,#0B1B4D_0%,#1D4ED8_55%,#38BDF8_120%)] p-4 text-white shadow-[0_20px_50px_-15px_rgba(29,78,216,0.8)]">
        <div className="flex gap-1">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/25">
              <motion.div
                className="h-full bg-white"
                initial={{ width: "0%" }}
                animate={{ width: i < step ? "100%" : i === step ? "60%" : "0%" }}
                transition={{ duration: 1.2, ease: "linear" }}
              />
            </div>
          ))}
        </div>
        <div aria-hidden className="absolute -right-10 -bottom-10 size-44 animate-spin-slow rounded-full border-[18px] border-white/10" />
        <AnimatePresence mode="wait">
          <motion.div
            key={Math.min(step, 2)}
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.5, ease: EASE }}
            className="relative mt-8"
          >
            {step <= 0 && (
              <>
                <p className="text-xs opacity-80">Semester ini kamu menuntaskan</p>
                <p className="num mt-2 text-6xl font-bold">
                  <Counter to={128} />
                </p>
                <p className="mt-1 font-serif text-2xl italic">tugas.</p>
              </>
            )}
            {step === 1 && (
              <>
                <p className="text-xs opacity-80">Matkul paling sibuk</p>
                <p className="mt-2 text-3xl leading-tight font-bold">Basis Data</p>
                <p className="num mt-2 text-sm opacity-90">31 tugas · 42 jam fokus</p>
              </>
            )}
            {step >= 2 && (
              <>
                <p className="text-xs opacity-80">Persona kamu</p>
                <p className="mt-2 font-serif text-3xl leading-tight italic">The Night Owl Strategist</p>
                <p className="mt-2 text-xs opacity-90">Paling produktif: Kamis, 21.00</p>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="hidden grid-cols-2 gap-3 md:grid">
        {[
          { l: "Tepat waktu", v: 94, s: "%" },
          { l: "File diarsipkan", v: 216, s: "" },
          { l: "Jam fokus", v: 186, s: "j" },
          { l: "Rata-rata lebih awal", v: 19, s: "j" },
        ].map((k, i) => (
          <motion.div
            key={k.l}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 + i * 0.08, ease: EASE }}
            className="rounded-lg border border-line p-4"
          >
            <p className="text-[11px] font-semibold tracking-wide text-subtle uppercase">{k.l}</p>
            <p className="mt-1 text-3xl font-bold text-strong">
              <Counter to={k.v} suffix={k.s} />
            </p>
          </motion.div>
        ))}
      </div>
    </div>
  )
}
