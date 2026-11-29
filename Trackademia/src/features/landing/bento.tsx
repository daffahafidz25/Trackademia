"use client"

import { useEffect, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  CalendarDays,
  FileText,
  FolderOpen,
  ListTodo,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
  type LucideIcon,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { TaskTrackerCard } from "@/features/task-tracker/task-tracker-card"
import { EASE, SectionHeading, SpotlightCard, fadeUp, staggerParent, type SubjectKey } from "@/components/shared/primitives"

function CardHead({ icon: Icon, kicker, title, desc }: { icon: LucideIcon; kicker: string; title: string; desc: string }) {
  return (
    <div className="relative z-10">
      <div className="mb-4 flex items-center gap-2.5">
        <span className="grid size-9 place-items-center rounded-md bg-brand-soft text-brand dark:text-glow">
          <Icon className="size-[18px]" />
        </span>
        <span className="text-xs font-bold tracking-wider text-brand uppercase dark:text-glow">{kicker}</span>
      </div>
      <h3 className="text-xl font-bold tracking-tight text-strong sm:text-[1.4rem]">{title}</h3>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-body">{desc}</p>
    </div>
  )
}

/* ───────────── 2. Google Calendar sync ───────────── */
function CalendarCard() {
  return (
    <SpotlightCard className="flex h-full flex-col p-6 sm:p-7">
      <CardHead
        icon={CalendarDays}
        kicker="Google Calendar"
        title="Sinkron dua arah."
        desc="Ubah deadline di Trackademia, Google Calendar ikut berubah — dan sebaliknya."
      />
      <div className="relative z-10 mt-6 flex flex-1 items-center justify-between gap-2">
        <div className="grid size-16 place-items-center rounded-lg bg-[linear-gradient(135deg,#1D4ED8,#38BDF8)] text-white shadow-[0_12px_30px_-10px_rgba(37,99,235,0.8)]">
          <ListTodo className="size-7" />
        </div>
        <div className="relative h-16 flex-1">
          <svg viewBox="0 0 200 60" className="absolute inset-0 h-full w-full" preserveAspectRatio="none" aria-hidden>
            <path d="M0 22 C 70 0, 130 0, 200 22" fill="none" stroke="var(--border-glass)" strokeWidth="2" strokeDasharray="4 5" />
            <path d="M0 38 C 70 60, 130 60, 200 38" fill="none" stroke="var(--border-glass)" strokeWidth="2" strokeDasharray="4 5" />
          </svg>
          {[0, 1, 2].map((i) => (
            <motion.span
              key={"a" + i}
              className="absolute top-[18%] size-2 rounded-full bg-glow shadow-[0_0_10px_var(--brand-glow)]"
              animate={{ left: ["0%", "100%"], opacity: [0, 1, 1, 0] }}
              transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.8, ease: "easeInOut" }}
            />
          ))}
          {[0, 1, 2].map((i) => (
            <motion.span
              key={"b" + i}
              className="absolute top-[70%] size-2 rounded-full bg-brand shadow-[0_0_10px_var(--brand-primary)]"
              animate={{ left: ["100%", "0%"], opacity: [0, 1, 1, 0] }}
              transition={{ duration: 2.4, repeat: Infinity, delay: 0.4 + i * 0.8, ease: "easeInOut" }}
            />
          ))}
          <span className="absolute top-1/2 left-1/2 grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-pill border border-line bg-[var(--bg-surface-solid)] text-brand dark:text-glow">
            <ArrowLeftRight className="size-4" />
          </span>
        </div>
        <div className="grid size-16 place-items-center rounded-lg border border-line bg-[var(--bg-surface-solid)]">
          <div className="w-9 overflow-hidden rounded-[6px] border border-line text-center">
            <div className="bg-[#EA4335] py-0.5 text-[8px] font-bold text-white">NOV</div>
            <div className="num text-base font-bold text-strong">21</div>
          </div>
        </div>
      </div>
    </SpotlightCard>
  )
}

/* ───────────── 3. Focus timer (real, working) ───────────── */
const MODES = [
  { k: "Fokus", m: 25 },
  { k: "Rehat", m: 5 },
  { k: "Long", m: 15 },
]
function TimerCard() {
  const [mode, setMode] = useState(0)
  const [left, setLeft] = useState(MODES[0].m * 60)
  const [playing, setRunning] = useState(false)
  const total = MODES[mode].m * 60
  const running = playing && left > 0 // stops by itself at 00:00

  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setLeft((l) => Math.max(l - 1, 0)), 1000)
    return () => clearInterval(id)
  }, [running])

  const pick = (i: number) => {
    setMode(i)
    setRunning(false)
    setLeft(MODES[i].m * 60)
  }
  const mm = String(Math.floor(left / 60)).padStart(2, "0")
  const ss = String(left % 60).padStart(2, "0")
  const R = 52
  const C = 2 * Math.PI * R

  return (
    <SpotlightCard className="flex h-full flex-col p-6 sm:p-7">
      <CardHead icon={Timer} kicker="Focus Timer" title="Pomodoro yang nempel ke tugas." desc="Setiap sesi tercatat otomatis di riwayat tugasmu." />
      <div className="relative z-10 mt-5 flex flex-1 flex-col items-center gap-5 sm:flex-row lg:flex-col xl:flex-row">
        <div className="relative grid size-32 shrink-0 place-items-center">
          <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90" aria-hidden>
            <circle cx="60" cy="60" r={R} fill="none" stroke="var(--border-glass)" strokeWidth="7" />
            <motion.circle
              cx="60"
              cy="60"
              r={R}
              fill="none"
              stroke="url(#tc2)"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={C}
              animate={{ strokeDashoffset: C * (left / total) }}
              transition={{ duration: 0.6, ease: EASE }}
            />
            <defs>
              <linearGradient id="tc2" x1="0" x2="1">
                <stop offset="0%" stopColor="#1D4ED8" />
                <stop offset="100%" stopColor="#38BDF8" />
              </linearGradient>
            </defs>
          </svg>
          <span className="num text-2xl font-semibold text-strong" aria-live="polite">
            {mm}:{ss}
          </span>
        </div>
        <div className="flex w-full flex-1 flex-col gap-3">
          <div className="flex rounded-pill bg-muted p-1" role="tablist" aria-label="Mode timer">
            {MODES.map((m, i) => (
              <button
                key={m.k}
                role="tab"
                aria-selected={mode === i}
                onClick={() => pick(i)}
                className={cn("relative flex-1 rounded-pill py-1.5 text-[11px] font-semibold transition-colors", mode === i ? "text-white" : "text-body hover:text-strong")}
              >
                {mode === i && <motion.span layoutId="timer-mode" className="absolute inset-0 rounded-pill bg-brand" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
                <span className="relative">{m.k}</span>
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <motion.button
              whileTap={{ scale: 0.92 }}
              whileHover={{ scale: 1.03 }}
              onClick={() => setRunning((r) => !r)}
              className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] text-sm font-semibold text-white shadow-[0_10px_24px_-10px_rgba(37,99,235,0.9)]"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span key={String(running)} initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} className="inline-flex">
                  {running ? <Pause className="size-4" /> : <Play className="size-4" />}
                </motion.span>
              </AnimatePresence>
              {running ? "Jeda" : "Mulai"}
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.88, rotate: -120 }}
              onClick={() => pick(mode)}
              aria-label="Reset timer"
              className="grid size-10 place-items-center rounded-pill border border-line text-body hover:text-strong"
            >
              <RotateCcw className="size-4" />
            </motion.button>
          </div>
        </div>
      </div>
    </SpotlightCard>
  )
}

/* ───────────── 4. Semester Wrapped (fan cards) ───────────── */
function WrappedCard() {
  const cards = [
    { t: "128", s: "tugas tuntas", bg: "linear-gradient(160deg,#0B1B4D,#1D4ED8)" },
    { t: "94%", s: "tepat waktu", bg: "linear-gradient(160deg,#1D4ED8,#38BDF8)" },
    { t: "Night Owl", s: "persona kamu", bg: "linear-gradient(160deg,#312E81,#4F46E5 60%,#38BDF8)" },
  ]
  return (
    <SpotlightCard className="group flex h-full flex-col p-6 sm:p-8">
      <CardHead
        icon={Sparkles}
        kicker="Semester Wrapped"
        title="Kilas balik semester, gaya story."
        desc="Total tugas, matkul tersibuk, hari paling produktif — ditutup dengan persona unik yang bisa kamu bagikan."
      />
      <div className="relative z-10 mt-6 flex h-52 flex-1 items-end justify-center">
        {cards.map((c, i) => (
          <motion.div
            key={c.s}
            className="absolute bottom-0 flex h-48 w-32 flex-col justify-end rounded-lg p-3.5 text-white shadow-[0_18px_40px_-14px_rgba(29,78,216,0.8)]"
            style={{ background: c.bg, zIndex: i === 1 ? 3 : 1 }}
            initial={false}
            animate={{ rotate: (i - 1) * 9, x: (i - 1) * 84, y: i === 1 ? 0 : 14 }}
            transition={{ type: "spring", stiffness: 200, damping: 20 }}
            whileHover={{ y: -14, rotate: 0, zIndex: 5 }}
          >
            <div className="absolute top-3 right-3 left-3 flex gap-1">
              {[0, 1, 2].map((k) => (
                <span key={k} className={cn("h-0.5 flex-1 rounded-full", k <= i ? "bg-white" : "bg-white/30")} />
              ))}
            </div>
            <p className={cn("leading-none font-bold", c.t.length > 5 ? "font-serif text-2xl font-normal italic" : "num text-3xl")}>{c.t}</p>
            <p className="mt-1 text-[11px] opacity-85">{c.s}</p>
          </motion.div>
        ))}
      </div>
    </SpotlightCard>
  )
}

/* ───────────── 5. My File ───────────── */
function FileCard() {
  const tags = ["Semua", "Materi", "Kuis", "Soal Ujian", "Catatan", "Referensi"]
  const files = [
    { n: "Materi-Normalisasi.pdf", tag: "Materi", c: "sky" },
    { n: "UTS-BasDat-2025.pdf", tag: "Soal Ujian", c: "indigo" },
    { n: "Kuis-2-ERD.docx", tag: "Kuis", c: "amber" },
    { n: "Catatan-SQL.md", tag: "Catatan", c: "emerald" },
    { n: "Ref-Elmasri-7e.pdf", tag: "Referensi", c: "violet" },
  ]
  const [tag, setTag] = useState("Semua")
  const list = files.filter((f) => tag === "Semua" || f.tag === tag)
  return (
    <SpotlightCard className="flex h-full flex-col p-6 sm:p-8">
      <CardHead
        icon={FolderOpen}
        kicker="My File"
        title="Arsip materi yang rapi sendiri."
        desc="Folder Academic Tracker dibuat otomatis di Google Drive. Lampiran tugas langsung terklasifikasi per matkul & tipe dokumen."
      />
      <div className="relative z-10 mt-5 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
        {tags.map((t) => (
          <button
            key={t}
            onClick={() => setTag(t)}
            className={cn(
              "relative shrink-0 rounded-pill px-3 py-1 text-[11px] font-semibold transition-colors",
              tag === t ? "text-white" : "bg-muted text-body hover:text-strong"
            )}
          >
            {tag === t && <motion.span layoutId="file-tag" className="absolute inset-0 rounded-pill bg-brand" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
            <span className="relative">{t}</span>
          </button>
        ))}
      </div>
      <motion.div layout className="relative z-10 mt-3 grid min-h-[132px] grid-cols-1 content-start gap-2 sm:grid-cols-2">
        <AnimatePresence mode="popLayout" initial={false}>
          {list.map((f) => (
            <motion.div
              layout
              key={f.n}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ type: "spring", stiffness: 400, damping: 30 }}
              whileHover={{ y: -2 }}
              className="flex items-center gap-2.5 rounded-md border border-line bg-[var(--bg-surface-solid)] p-2.5"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-[8px]" style={{ background: `color-mix(in oklab, var(--mk-${f.c}) 14%, transparent)` }}>
                <FileText className="size-4" style={{ color: `var(--mk-${f.c})` }} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[12px] font-semibold text-strong">{f.n}</p>
                <p className="text-[10px] text-subtle">{f.tag} · Basis Data</p>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </motion.div>
    </SpotlightCard>
  )
}

/* ───────────── 6. Reminder ───────────── */
function ReminderCard() {
  const opts = ["H-3", "H-1", "H-6 jam", "Kustom"]
  const [on, setOn] = useState<string[]>(["H-1", "H-6 jam"])
  return (
    <SpotlightCard className="flex h-full flex-col p-6 sm:p-7">
      <CardHead icon={Bell} kicker="Reminder" title="Diingatkan sebelum panik." desc="Atur pengingat otomatis atau jam spesifik untuk tiap tugas." />
      <div className="relative z-10 mt-5 grid grid-cols-2 gap-2">
        {opts.map((o) => {
          const active = on.includes(o)
          return (
            <motion.button
              key={o}
              whileTap={{ scale: 0.95 }}
              onClick={() => setOn((s) => (s.includes(o) ? s.filter((x) => x !== o) : [...s, o]))}
              aria-pressed={active}
              className={cn(
                "flex items-center justify-between rounded-md border px-3 py-2.5 text-[13px] font-semibold transition-colors",
                active ? "border-brand/50 bg-brand-soft text-strong" : "border-line text-body hover:border-brand/30"
              )}
            >
              <span className="num">{o}</span>
              <span className={cn("relative h-5 w-9 rounded-pill transition-colors", active ? "bg-brand" : "bg-line")}>
                <motion.span
                  layout
                  transition={{ type: "spring", stiffness: 600, damping: 32 }}
                  className={cn("absolute top-0.5 size-4 rounded-full bg-white shadow", active ? "right-0.5" : "left-0.5")}
                />
              </span>
            </motion.button>
          )
        })}
      </div>
    </SpotlightCard>
  )
}

/* ───────────── 7. Dashboard stats ───────────── */
function StatsCard() {
  const bars: { s: SubjectKey; v: number }[] = [
    { s: "basdat", v: 92 },
    { s: "kalkulus", v: 74 },
    { s: "ddp", v: 60 },
    { s: "fisika", v: 42 },
  ]
  const done = 68
  const R = 34
  const C = 2 * Math.PI * R
  return (
    <SpotlightCard className="flex h-full flex-col p-6 sm:p-7">
      <CardHead icon={BarChart3} kicker="Dashboard" title="Statistik akademik mingguan." desc="Rasio tugas selesai & beban tugas per matkul, sekali lihat." />
      <div className="relative z-10 mt-5 flex flex-1 items-center gap-5">
        <div className="relative grid size-24 shrink-0 place-items-center">
          <svg viewBox="0 0 80 80" className="absolute inset-0 -rotate-90" aria-hidden>
            <circle cx="40" cy="40" r={R} fill="none" stroke="var(--border-glass)" strokeWidth="9" />
            <motion.circle
              cx="40"
              cy="40"
              r={R}
              fill="none"
              stroke="var(--brand-primary)"
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray={C}
              initial={{ strokeDashoffset: C }}
              whileInView={{ strokeDashoffset: C * (1 - done / 100) }}
              viewport={{ once: true }}
              transition={{ duration: 1.4, ease: EASE }}
            />
          </svg>
          <div className="text-center">
            <p className="num text-lg font-bold text-strong">{done}%</p>
            <p className="text-[9px] text-subtle">selesai</p>
          </div>
        </div>
        <div className="flex-1 space-y-2.5">
          {bars.map((b, i) => (
            <div key={b.s} className="flex items-center gap-2">
              <span className="w-16 truncate text-[11px] font-medium text-body">{b.s === "basdat" ? "BasDat" : b.s === "kalkulus" ? "Kalkulus" : b.s === "ddp" ? "DDP" : "Fisika"}</span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-line">
                <motion.div
                  className="h-full rounded-full"
                  style={{ background: `var(--mk-${b.s === "basdat" ? "teal" : b.s === "kalkulus" ? "cobalt" : b.s === "ddp" ? "violet" : "amber"})` }}
                  initial={{ width: 0 }}
                  whileInView={{ width: `${b.v}%` }}
                  viewport={{ once: true }}
                  transition={{ duration: 1, delay: 0.2 + i * 0.1, ease: EASE }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </SpotlightCard>
  )
}

/* ───────────── Section ───────────── */
export function Bento() {
  return (
    <section id="fitur" className="relative py-28 sm:py-36">
      <div aria-hidden className="pointer-events-none absolute top-40 left-1/2 -z-10 size-[50rem] -translate-x-1/2 rounded-full opacity-40 blur-3xl" style={{ background: "radial-gradient(closest-side, color-mix(in oklab, var(--brand-primary) 30%, transparent), transparent)" }} />
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeading
          eyebrow="Fitur unggulan"
          title="Semua yang kamu butuh buat"
          accent="survive semester."
          desc="Dari daftar tugas sampai kilas balik akhir semester — dirancang untuk mahasiswa yang ingin produktif tanpa merasa dikejar-kejar."
        />

        <motion.div
          variants={staggerParent(0.1)}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "0px 0px -10% 0px" }}
          className="mt-16 grid auto-rows-auto grid-cols-1 gap-4 md:grid-cols-6 lg:gap-5"
        >
          <motion.div variants={fadeUp} className="md:col-span-6 lg:col-span-4 lg:row-span-2">
            <TaskTrackerCard head={(p) => <CardHead {...p} />} />
          </motion.div>
          <motion.div variants={fadeUp} className="md:col-span-3 lg:col-span-2">
            <CalendarCard />
          </motion.div>
          <motion.div variants={fadeUp} className="md:col-span-3 lg:col-span-2">
            <TimerCard />
          </motion.div>
          <motion.div variants={fadeUp} className="md:col-span-3">
            <WrappedCard />
          </motion.div>
          <motion.div variants={fadeUp} className="md:col-span-3">
            <FileCard />
          </motion.div>
          <motion.div variants={fadeUp} className="md:col-span-3">
            <ReminderCard />
          </motion.div>
          <motion.div variants={fadeUp} className="md:col-span-3">
            <StatsCard />
          </motion.div>
        </motion.div>
      </div>
    </section>
  )
}
