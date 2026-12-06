"use client"

import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion, useDragControls } from "motion/react"
import { ChevronDown, GripVertical, Link2, Maximize2, Minus, Pause, PictureInPicture2, Play, RotateCcw, SkipForward, Timer, X } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useCourses } from "@/components/shared/courses"
import { NotifyTest } from "@/components/shared/notify-test"
import { useToast } from "@/components/shared/toast"
import { cn } from "@/lib/utils"
import { isDone } from "@/features/tasks/data"
import { useTasks } from "@/features/tasks/use-tasks"
import { labelOf, useFocusTimer } from "./timer"
import { ClockText, CustomHint, DurationFields, ModePills, PhaseSwitch, PopupSettings, TimerRing, btnGhost, btnPrimary, fmtClock } from "./timer-ui"

export { fmtClock }

/**
 * Floating Focus Timer on every signed-in page except /focus (WBS: Focus Timer #3):
 * a compact draggable mini-player while a session runs, which expands into the full control panel.
 */
export function FocusFloating() {
  const t = useFocusTimer()
  const pathname = usePathname()
  const constraints = useRef<HTMLDivElement>(null)
  const onFocusPage = pathname.startsWith("/focus")
  const showPanel = t.panel && !onFocusPage
  const showMini = !showPanel && t.active && !t.hidden && !onFocusPage

  return (
    <div ref={constraints} className="pointer-events-none fixed inset-3 z-[60] md:inset-5">
      <AnimatePresence mode="popLayout">
        {showPanel && <Panel key="panel" constraints={constraints} />}
        {showMini && <Mini key="mini" constraints={constraints} />}
      </AnimatePresence>
    </div>
  )
}

/* ───────────── mini-player ───────────── */
function Mini({ constraints }: { constraints: React.RefObject<HTMLDivElement | null> }) {
  const t = useFocusTimer()
  const [collapsed, setCollapsed] = useState(false)
  useEffect(() => {
    // start compact on phones so it doesn't cover content
    if (window.matchMedia("(max-width: 767px)").matches) {
      const id = setTimeout(() => setCollapsed(true), 0)
      return () => clearTimeout(id)
    }
  }, [])
  const pct = t.total ? 1 - t.left / t.total : 0
  const R = 17
  const C = 2 * Math.PI * R

  return (
    <motion.div
      drag
      dragConstraints={constraints}
      dragMomentum={false}
      dragElastic={0.12}
      whileDrag={{ scale: 1.04, cursor: "grabbing" }}
      initial={{ opacity: 0, y: 40, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 30, scale: 0.9 }}
      transition={{ type: "spring", stiffness: 260, damping: 24 }}
      className="glass pointer-events-auto absolute right-0 bottom-20 rounded-xl shadow-[var(--shadow-pop)] md:bottom-0"
      aria-label="Focus timer mini-player"
      role="region"
    >
      <div className={cn("flex items-center gap-2.5 p-2.5 pr-3", collapsed && "pr-2.5")}>
        <span className="hidden cursor-grab text-subtle sm:block" aria-hidden>
          <GripVertical className="size-4" />
        </span>
        <button onClick={t.openPanel} aria-label="Buka panel Focus Timer" title="Buka panel" className="group flex min-w-0 items-center gap-3 rounded-lg text-left">
          <span className="relative grid size-10 shrink-0 place-items-center">
            <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90" aria-hidden>
              <circle cx="20" cy="20" r={R} fill="none" stroke="var(--border-glass)" strokeWidth="3.5" />
              <circle
                cx="20"
                cy="20"
                r={R}
                fill="none"
                stroke="var(--brand-glow)"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={C}
                strokeDashoffset={C * (1 - pct)}
                className="transition-[stroke-dashoffset] duration-300 ease-linear"
              />
            </svg>
            <Timer className={cn("size-4 text-brand transition-transform group-hover:scale-110 dark:text-glow", t.running && "animate-pulse")} />
          </span>
          <span className="min-w-0">
            <span className="num block text-lg leading-none font-semibold text-strong" aria-live="off">
              {fmtClock(t.left)}
            </span>
            {!collapsed && (
              <span className="mt-1 block max-w-[10rem] truncate text-[11px] text-subtle">{t.linked ? t.linked.title : `${labelOf(t.mode, t.phase)}${t.running ? "" : " · dijeda"}`}</span>
            )}
          </span>
        </button>
        <div className="flex items-center gap-1">
          <motion.button
            whileTap={{ scale: 0.85 }}
            onClick={t.toggle}
            aria-label={t.running ? "Jeda timer" : "Lanjutkan timer"}
            className="grid size-9 place-items-center rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] text-white shadow-[0_8px_18px_-8px_rgba(37,99,235,0.9)]"
          >
            {t.running ? <Pause className="size-4" /> : <Play className="size-4" />}
          </motion.button>
          {!collapsed && (
            <motion.button
              whileTap={{ scale: 0.85 }}
              onClick={t.openPanel}
              aria-label="Perluas jadi panel"
              className="grid size-9 place-items-center rounded-pill text-body hover:bg-muted hover:text-strong"
            >
              <Maximize2 className="size-4" />
            </motion.button>
          )}
          <motion.button
            whileTap={{ scale: 0.85 }}
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Tampilkan detail" : "Ciutkan mini-player"}
            className="grid size-9 place-items-center rounded-pill text-body hover:bg-muted hover:text-strong"
          >
            <motion.span animate={{ rotate: collapsed ? 180 : 0 }} className="inline-flex">
              <ChevronDown className="size-4" />
            </motion.span>
          </motion.button>
        </div>
      </div>
    </motion.div>
  )
}

/* ───────────── expanded panel ───────────── */
function Panel({ constraints }: { constraints: React.RefObject<HTMLDivElement | null> }) {
  const t = useFocusTimer()
  const toast = useToast()
  const drag = useDragControls()
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && t.closePanel()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [t])

  const close = () => {
    t.dismiss()
    if (t.running) toast({ tone: "info", title: "Timer tetap berjalan", desc: "Buka lagi lewat menu Focus Timer atau tombol Focus Timer di Dashboard." })
  }

  return (
    <motion.section
      ref={ref}
      drag
      dragListener={false}
      dragControls={drag}
      dragConstraints={constraints}
      dragMomentum={false}
      dragElastic={0.08}
      initial={{ opacity: 0, y: 30, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 24, scale: 0.94 }}
      transition={{ type: "spring", stiffness: 300, damping: 28 }}
      style={{ transformOrigin: "bottom right" }}
      className="glass pointer-events-auto absolute right-0 bottom-20 flex max-h-[calc(100dvh-7.5rem)] w-[min(22rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl shadow-[var(--shadow-pop)] md:bottom-0 md:max-h-[calc(100dvh-2.5rem)]"
      role="dialog"
      aria-label="Focus Timer"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 left-1/2 size-64 -translate-x-1/2 rounded-full opacity-40 blur-3xl"
        style={{ background: "radial-gradient(closest-side, var(--brand-primary), transparent)" }}
      />

      {/* header = drag handle */}
      <header onPointerDown={(e) => drag.start(e)} className="relative flex cursor-grab touch-none items-center gap-2 px-4 pt-3.5 pb-2 active:cursor-grabbing">
        <Timer className="size-4 text-brand dark:text-glow" />
        <h2 className="flex-1 text-sm font-bold text-strong">Focus Timer</h2>
        <IconBtn label={t.pip ? "Tutup pop-up" : "Buka pop-up sekarang"} onClick={() => (t.pip ? t.closePip() : void t.openPip())} active={!!t.pip}>
          <PictureInPicture2 className="size-4" />
        </IconBtn>
        <IconBtn label="Kecilkan" onClick={t.closePanel}>
          <Minus className="size-4" />
        </IconBtn>
        <IconBtn label="Tutup" onClick={close}>
          <X className="size-4" />
        </IconBtn>
      </header>

      <div className="relative min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 pb-4">
        <ModePills />
        <PhaseSwitch />
        <DurationFields />

        <div className="grid place-items-center pt-1">
          <TimerRing size={176} stroke={11}>
            <div>
              <ClockText className="num text-[2.6rem] leading-none font-semibold tracking-tight text-strong" />
              <p className="mt-1.5 text-xs font-semibold text-subtle">
                {labelOf(t.mode, t.phase)}
                {t.active && !t.running ? " · dijeda" : ""}
              </p>
              <CustomHint />
            </div>
          </TimerRing>
        </div>

        <div className="flex items-center justify-center gap-2.5">
          <button onClick={t.reset} aria-label="Reset timer" title="Reset" className={cn(btnGhost, "size-11")}>
            <RotateCcw className="size-4" />
          </button>
          <button onClick={t.toggle} className={cn(btnPrimary, "h-12 min-w-32 px-6 text-sm")}>
            {t.running ? <Pause className="size-4" /> : <Play className="size-4" />}
            {t.running ? "Jeda" : t.active ? "Lanjut" : "Mulai"}
          </button>
          <button onClick={t.skip} aria-label="Lewati sesi" title="Lewati" className={cn(btnGhost, "size-11")}>
            <SkipForward className="size-4" />
          </button>
        </div>

        <TaskLink />

        <div className="border-t border-line pt-3">
          <PopupSettings />
          <div className="mt-3">
            <p className="mb-1.5 text-xs font-semibold text-strong">Notifikasi saat waktu habis</p>
            <NotifyTest />
          </div>
        </div>
        <div className="flex justify-end">
          <Link href="/focus" onClick={t.closePanel} className="shrink-0 text-[11px] font-semibold text-brand hover:underline dark:text-glow">
            Halaman penuh →
          </Link>
        </div>
      </div>
    </motion.section>
  )
}

function TaskLink() {
  const t = useFocusTimer()
  const { tasks } = useTasks()
  const { courseOf } = useCourses()
  const open = tasks.filter((x) => !isDone(x)).sort((a, b) => a.deadline - b.deadline)
  return (
    <label className="block">
      <span className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-subtle">
        <Link2 className="size-3" /> Sedang mengerjakan
      </span>
      <select
        value={t.linked?.id ?? ""}
        disabled={t.active}
        onChange={(e) => {
          const task = open.find((x) => x.id === e.target.value)
          t.link(task ? { id: task.id, title: task.title, course: task.subject ? courseOf(task.subject).name : undefined } : null)
        }}
        className="h-10 w-full rounded-pill border border-line bg-[var(--bg-surface-solid)] px-3 text-xs font-semibold text-strong outline-none focus:border-brand"
      >
        <option value="">Tanpa tugas — fokus bebas</option>
        {t.linked && !open.some((x) => x.id === t.linked!.id) && <option value={t.linked.id}>{t.linked.title}</option>}
        {open.map((x) => (
          <option key={x.id} value={x.id}>
            {x.title}
            {x.subject ? ` · ${courseOf(x.subject).name}` : ""}
          </option>
        ))}
      </select>
    </label>
  )
}

function IconBtn({ label, onClick, active, children }: { label: string; onClick: () => void; active?: boolean; children: React.ReactNode }) {
  return (
    <motion.button
      whileTap={{ scale: 0.85 }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={cn("grid size-8 place-items-center rounded-pill transition-colors hover:bg-muted hover:text-strong", active ? "bg-brand-soft text-brand dark:text-glow" : "text-body")}
    >
      {children}
    </motion.button>
  )
}
