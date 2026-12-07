"use client"

import { useEffect, useState, type ReactNode } from "react"
import { AnimatePresence, motion } from "motion/react"
import {
  BellRing,
  BookOpen,
  Calendar,
  Check,
  Download,
  ExternalLink,
  FileSpreadsheet,
  GraduationCap,
  HardDrive,
  Link2,
  LogOut,
  Monitor,
  Moon,
  Palette,
  PanelLeft,
  PanelLeftClose,
  RefreshCw,
  Sparkles,
  Sun,
  Timer,
  Trash2,
  Unplug,
  UserRound,
  Volume2,
  type LucideIcon,
} from "lucide-react"
import Link from "next/link"
import { Topbar } from "@/components/layout/app-shell"
import { useBackend } from "@/components/shared/backend"
import { useGoogle } from "@/components/shared/google"
import { PageHeader } from "@/components/shared/page-header"
import { EASE, Reveal } from "@/components/shared/primitives"
import { readThemePref, setThemePref, useTheme, type ThemePref } from "@/components/shared/theme-provider"
import { NotifyTest } from "@/components/shared/notify-test"
import { useToast } from "@/components/shared/toast"
import { useSemester, useSemesterDates, useUser, type ApiUser } from "@/components/shared/user"
import { api, downloadFile, errorText } from "@/lib/api"
import { DEFAULT_TASK_DEFAULTS, readTaskDefaults, setMotionPref, setSidebarCollapsed, useMotionPref, useSidebarCollapsed, writeTaskDefaults, type TaskDefaults } from "@/lib/preferences"
import { cn } from "@/lib/utils"
import { useNotifs } from "@/features/notifications/notifications"
import { useFocusTimer, type TimerCfg } from "@/features/focus-timer/timer"
import { PopupSettings } from "@/features/focus-timer/timer-ui"
import { LEVELS, LEVEL_TONE } from "@/features/tasks/data"
import { ReminderForm } from "@/features/tasks/reminder-modal"
import { Switch } from "@/features/tasks/task-drawer"
import { CourseManager } from "./course-manager"
import { useReminders, useTasks } from "@/features/tasks/use-tasks"

const SECTIONS: [string, string, LucideIcon][] = [
  ["tampilan", "Tampilan", Palette],
  ["notifikasi", "Notifikasi & pengingat", BellRing],
  ["fokus", "Focus Timer", Timer],
  ["akademik", "Akademik", GraduationCap],
  ["matkul", "Mata kuliah", BookOpen],
  ["google", "Integrasi Google", Link2],
  ["akun", "Akun & data", UserRound],
]

/** Pengaturan: every per-user / per-device option in one place (most of them used to live in scattered modals). */
export function SettingsPage() {
  const sem = useSemester()
  const [active, setActive] = useState(SECTIONS[0][0])

  // scroll-spy: highlight the section currently in view
  useEffect(() => {
    const els = SECTIONS.map(([id]) => document.getElementById(id)).filter(Boolean) as HTMLElement[]
    const io = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
        if (top) setActive(top.target.id)
      },
      { rootMargin: "-20% 0px -65% 0px" }
    )
    els.forEach((el) => io.observe(el))
    // deep link (#google after the OAuth round-trip)
    const hash = location.hash.slice(1)
    const t = hash ? setTimeout(() => document.getElementById(hash)?.scrollIntoView({ behavior: "smooth", block: "start" }), 500) : undefined
    return () => {
      io.disconnect()
      clearTimeout(t)
    }
  }, [])

  const go = (id: string) => {
    setActive(id)
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" })
    history.replaceState(null, "", `#${id}`)
  }

  return (
    <>
      <Topbar crumbs={["Academic Tracker", sem.label, "Pengaturan"]} search="Cari…" />
      <PageHeader eyebrow={sem.eyebrow} title="Pengaturan" accent="sesuai gayamu." subtitle="Tampilan, pengingat, focus timer, dan akun — semua di satu tempat. Perubahan tersimpan otomatis." />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
        {/* section nav: sticky list on desktop, scrollable chips on mobile */}
        <nav aria-label="Bagian pengaturan" className="sticky top-3 z-20 -mx-3 min-w-0 lg:top-24 lg:mx-0 lg:self-start">
          <div className="glass flex gap-1 overflow-x-auto px-3 py-2 [scrollbar-width:none] lg:flex-col lg:overflow-visible lg:rounded-xl lg:p-2">
            {SECTIONS.map(([id, label, Icon]) => (
              <button
                key={id}
                onClick={() => go(id)}
                aria-current={active === id ? "true" : undefined}
                className={cn(
                  "relative flex shrink-0 items-center gap-2.5 rounded-pill px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors lg:rounded-md lg:text-sm",
                  active === id ? "text-white" : "text-body hover:text-strong"
                )}
              >
                {active === id && (
                  <motion.span
                    layoutId="settings-nav"
                    className="absolute inset-0 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] shadow-[0_8px_20px_-10px_rgba(37,99,235,0.9)] lg:rounded-md"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                )}
                <Icon className="relative size-4" />
                <span className="relative">{label}</span>
              </button>
            ))}
          </div>
        </nav>

        <div className="min-w-0 space-y-8 pb-16">
          <AppearanceSection />
          <NotificationSection />
          <FocusSection />
          <AcademicSection />
          <CourseSection />
          <GoogleSection />
          <AccountSection />
        </div>
      </div>
    </>
  )
}

/* ───────────────────────────── building blocks ───────────────────────────── */
function Section({ id, icon: Icon, title, desc, children }: { id: string; icon: LucideIcon; title: string; desc: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24">
      <Reveal className="mb-3 flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-lg bg-brand-soft text-brand dark:text-glow">
          <Icon className="size-5" />
        </span>
        <div>
          <h2 id={`${id}-title`} className="text-lg font-bold tracking-tight text-strong">
            {title}
          </h2>
          <p className="text-xs text-subtle">{desc}</p>
        </div>
      </Reveal>
      <div className="space-y-4">{children}</div>
    </section>
  )
}

function Card({ title, desc, children, delay = 0.05 }: { title?: string; desc?: string; children: ReactNode; delay?: number }) {
  return (
    <Reveal delay={delay} className="surface rounded-xl p-4 sm:p-5">
      {title && <h3 className="text-sm font-bold text-strong">{title}</h3>}
      {desc && <p className="mt-0.5 text-xs text-subtle">{desc}</p>}
      <div className={cn(title || desc ? "mt-4" : "")}>{children}</div>
    </Reveal>
  )
}

function Row({ label, hint, children, className }: { label: ReactNode; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-2 border-b border-line py-3.5 first:pt-0 last:border-b-0 last:pb-0 sm:flex-row sm:items-center sm:gap-4", className)}>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-strong">{label}</p>
        {hint && <p className="mt-0.5 text-xs leading-snug text-subtle">{hint}</p>}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

function Segmented<T extends string | number>({ value, options, onChange, label, id }: { value: T; options: [T, string, LucideIcon?][]; onChange: (v: T) => void; label: string; id: string }) {
  return (
    <div className="flex rounded-pill border border-line bg-[var(--bg-surface-solid)] p-1" role="radiogroup" aria-label={label}>
      {options.map(([v, l, Icon]) => (
        <button
          key={String(v)}
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={cn(
            "relative flex items-center gap-1.5 rounded-pill px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors",
            value === v ? "text-white" : "text-body hover:text-strong"
          )}
        >
          {value === v && (
            <motion.span layoutId={`seg-${id}`} className="absolute inset-0 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)]" transition={{ type: "spring", stiffness: 420, damping: 34 }} />
          )}
          {Icon && <Icon className="relative size-3.5" />}
          <span className="relative">{l}</span>
        </button>
      ))}
    </div>
  )
}

function Slider({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  return (
    <div className="flex w-48 items-center gap-2">
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={value}
        onChange={(e) => onChange(+e.target.value)}
        aria-label={label}
        className="h-1.5 flex-1 cursor-pointer accent-[var(--brand-primary)]"
      />
      <span className="num w-9 text-right text-xs font-semibold text-body">{Math.round(value * 100)}%</span>
    </div>
  )
}

const btn =
  "inline-flex h-9 items-center gap-1.5 rounded-pill border border-line bg-[var(--bg-surface-solid)] px-3.5 text-xs font-semibold text-strong transition-colors hover:border-brand/50 hover:bg-brand-soft disabled:opacity-50"
const btnPrimary =
  "inline-flex h-9 items-center gap-1.5 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] px-4 text-xs font-semibold text-white shadow-[0_10px_24px_-12px_rgba(37,99,235,0.9)] transition-transform active:scale-95 disabled:opacity-50"
const inputCls = "num h-9 rounded-md border border-line bg-[var(--bg-surface-solid)] px-2.5 text-sm text-strong outline-none [color-scheme:light] focus:border-brand dark:[color-scheme:dark]"

/** small "Tersimpan ✓" flash after a change */
function useSaved() {
  const [saved, setSaved] = useState(0)
  useEffect(() => {
    if (!saved) return
    const t = setTimeout(() => setSaved(0), 1600)
    return () => clearTimeout(t)
  }, [saved])
  const badge = (
    <AnimatePresence>
      {saved > 0 && (
        <motion.span
          key={saved}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-mk-emerald"
        >
          <Check className="size-3.5" /> Tersimpan
        </motion.span>
      )}
    </AnimatePresence>
  )
  return { flash: () => setSaved((n) => n + 1), badge }
}

/* ───────────────────────────── 1. Tampilan ───────────────────────────── */
function AppearanceSection() {
  const { theme } = useTheme()
  const [pref, setPref] = useState<ThemePref>("system")
  const collapsed = useSidebarCollapsed()
  const motionPref = useMotionPref()
  useEffect(() => {
    const t = setTimeout(() => setPref(readThemePref()), 0)
    return () => clearTimeout(t)
  }, [])
  const pick = (p: ThemePref) => {
    setPref(p)
    setThemePref(p)
  }
  const THEMES: [ThemePref, string, LucideIcon][] = [
    ["light", "Terang", Sun],
    ["dark", "Gelap", Moon],
    ["system", "Ikuti sistem", Monitor],
  ]
  return (
    <Section id="tampilan" icon={Palette} title="Tampilan" desc="Tema, menu samping, dan animasi — tersimpan di perangkat ini.">
      <Card title="Tema" desc={`Sekarang: ${theme === "dark" ? "Midnight Cramming (gelap)" : "Daylight Lecture (terang)"}`}>
        <div className="grid grid-cols-3 gap-2 sm:gap-3" role="radiogroup" aria-label="Tema">
          {THEMES.map(([p, label, Icon]) => (
            <motion.button
              key={p}
              role="radio"
              aria-checked={pref === p}
              whileTap={{ scale: 0.97 }}
              onClick={() => pick(p)}
              className={cn("group rounded-xl border-2 p-2 text-left transition-colors", pref === p ? "border-brand" : "border-line hover:border-brand/40")}
            >
              <ThemePreview kind={p} />
              <span className="mt-2 flex items-center gap-1.5 px-1 text-xs font-semibold text-strong">
                <Icon className="size-3.5" /> {label}
                {pref === p && <Check className="ml-auto size-3.5 text-brand dark:text-glow" />}
              </span>
            </motion.button>
          ))}
        </div>
      </Card>
      <Card>
        <Row label="Menu samping" hint="Tampilan sidebar di layar lebar. Pintasan: Ctrl + B.">
          <Segmented
            id="sidebar"
            label="Menu samping"
            value={collapsed ? "icon" : "full"}
            onChange={(v) => setSidebarCollapsed(v === "icon")}
            options={[
              ["full", "Penuh", PanelLeft],
              ["icon", "Ikon saja", PanelLeftClose],
            ]}
          />
        </Row>
        <Row label="Kurangi animasi" hint="Matikan efek gerak & transisi. Pengaturan sistem operasi tetap dihormati.">
          <Switch on={motionPref === "reduce"} onChange={(v) => setMotionPref(v ? "reduce" : "system")} label="Kurangi animasi" />
        </Row>
      </Card>
    </Section>
  )
}

function ThemePreview({ kind }: { kind: ThemePref }) {
  const half = (dark: boolean) => (
    <div className={cn("flex h-full flex-1 gap-1 p-1.5", dark ? "bg-[#040711]" : "bg-[#F4F8FF]")}>
      <div className={cn("w-3 rounded-sm", dark ? "bg-[#0D152B]" : "bg-white")} />
      <div className="flex flex-1 flex-col gap-1">
        <div className={cn("h-1.5 w-3/4 rounded-full", dark ? "bg-[#1E293B]" : "bg-[#DBE5F5]")} />
        <div className="h-1.5 w-1/2 rounded-full bg-[#2563EB]" />
        <div className={cn("mt-auto h-4 rounded-sm", dark ? "bg-[#0D152B]" : "bg-white")} />
      </div>
    </div>
  )
  return (
    <div className="flex aspect-[16/10] overflow-hidden rounded-lg border border-line">
      {kind === "system" ? (
        <>
          {half(false)}
          {half(true)}
        </>
      ) : (
        half(kind === "dark")
      )}
    </div>
  )
}

/* ───────────────────────────── 2. Notifikasi & pengingat ───────────────────────────── */
function NotificationSection() {
  const { cfg, save } = useReminders()
  const n = useNotifs()
  const { flash, badge } = useSaved()
  const setP = (p: Parameters<typeof n.setPrefs>[0]) => {
    n.setPrefs(p)
    flash()
  }
  return (
    <Section id="notifikasi" icon={BellRing} title="Notifikasi & pengingat" desc="Kapan Trackademia mengingatkan deadline, dan bagaimana caranya.">
      <Card title="Pengingat deadline" desc="Berlaku untuk semua tugas yang pengingatnya aktif · tersimpan di akunmu.">
        <ReminderForm key={JSON.stringify(cfg)} cfg={cfg} onSave={save} inline />
      </Card>
      <Card title="Suara & jam tenang" desc="Tersimpan di perangkat ini.">
        <div className="mb-3 flex justify-end">{badge}</div>
        <Row label="Suara notifikasi" hint="Bunyi setiap ada notifikasi baru; tugas terlambat punya nada berbeda.">
          <Switch
            on={n.sound}
            onChange={(v) => {
              n.setSound(v)
              flash()
            }}
            label="Suara notifikasi"
          />
        </Row>
        <Row
          label="Volume"
          hint={
            <span className="inline-flex gap-2">
              <button type="button" onClick={() => n.testSound()} className="font-semibold text-brand hover:underline dark:text-glow">
                Tes nada biasa
              </button>
              ·
              <button type="button" onClick={() => n.testSound(true)} className="font-semibold text-mk-rose hover:underline">
                Tes nada terlambat
              </button>
            </span>
          }
        >
          <Slider value={n.prefs.volume} onChange={(v) => setP({ volume: v })} label="Volume notifikasi" />
        </Row>
        <Row label="Jam tenang" hint="Tanpa suara di rentang jam ini. Notifikasi tetap masuk ke lonceng.">
          <Switch on={n.prefs.quiet} onChange={(v) => setP({ quiet: v })} label="Jam tenang" />
          <AnimatePresence initial={false}>
            {n.prefs.quiet && (
              <motion.span
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: "auto" }}
                exit={{ opacity: 0, width: 0 }}
                transition={{ ease: EASE }}
                className="flex items-center gap-1.5 overflow-hidden text-xs text-body"
              >
                <input type="time" value={n.prefs.quietFrom} onChange={(e) => e.target.value && setP({ quietFrom: e.target.value })} aria-label="Jam tenang mulai" className={inputCls} />
                –
                <input type="time" value={n.prefs.quietTo} onChange={(e) => e.target.value && setP({ quietTo: e.target.value })} aria-label="Jam tenang selesai" className={inputCls} />
              </motion.span>
            )}
          </AnimatePresence>
        </Row>
        <Row label="Notifikasi browser" hint="Dipakai pengingat & Focus Timer saat kamu lagi di tab atau aplikasi lain. Pakai “Tes 5 detik”, lalu pindah aplikasi untuk mengecek.">
          <NotifyTest />
        </Row>
      </Card>
    </Section>
  )
}

/* ───────────────────────────── 3. Focus Timer ───────────────────────────── */
function FocusSection() {
  const t = useFocusTimer()
  const { flash, badge } = useSaved()
  const fields: [keyof TimerCfg, string][] = [
    ["focus", "Fokus"],
    ["break", "Istirahat"],
    ["long", "Istirahat panjang"],
    ["custom", "Kustom"],
  ]
  return (
    <Section id="fokus" icon={Timer} title="Focus Timer" desc="Durasi bawaan, siklus Pomodoro, alarm, dan pop-up. Tersimpan di perangkat ini.">
      <Card title="Durasi (menit)" desc={t.active ? "Timer sedang berjalan — durasi baru dipakai mulai sesi berikutnya." : "Dipakai saat timer dimulai."}>
        <div className="mb-3 flex justify-end">{badge}</div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {fields.map(([k, l]) => (
            <MinuteField
              key={k}
              label={l}
              value={t.cfg[k]}
              onCommit={(v) => {
                t.setCfg({ [k]: v })
                flash()
              }}
            />
          ))}
        </div>
      </Card>
      <Card>
        <Row label="Istirahat panjang setiap" hint="Setelah sekian sesi fokus Pomodoro, otomatis lanjut ke istirahat panjang.">
          <select
            value={t.prefs.cycles}
            onChange={(e) => {
              t.setPrefs({ cycles: +e.target.value })
              flash()
            }}
            aria-label="Sesi sebelum istirahat panjang"
            className={cn(inputCls, "pr-7 font-sans")}
          >
            <option value={0}>Tidak pernah</option>
            {[2, 3, 4, 5, 6].map((c) => (
              <option key={c} value={c}>
                {c} sesi fokus
              </option>
            ))}
          </select>
        </Row>
        <Row label="Mulai otomatis sesi berikutnya" hint="Tanpa jendela “Sesi selesai” — istirahat/fokus berikutnya langsung berjalan.">
          <Switch
            on={t.prefs.autoStart}
            onChange={(v) => {
              t.setPrefs({ autoStart: v })
              flash()
            }}
            label="Mulai otomatis sesi berikutnya"
          />
        </Row>
        <Row
          label="Volume alarm"
          hint={
            <button type="button" onClick={t.testAlarm} className="inline-flex items-center gap-1 font-semibold text-brand hover:underline dark:text-glow">
              <Volume2 className="size-3" /> Tes alarm
            </button>
          }
        >
          <Slider value={t.prefs.alarmVolume} onChange={(v) => t.setPrefs({ alarmVolume: v })} label="Volume alarm" />
        </Row>
      </Card>
      <Card title="Pop-up & suara latar">
        <PopupSettings />
      </Card>
    </Section>
  )
}

function MinuteField({ label, value, onCommit }: { label: string; value: number; onCommit: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft !== null && +draft > 0 && +draft !== value) onCommit(+draft)
    setDraft(null)
  }
  return (
    <label className="block rounded-lg border border-line bg-[var(--bg-surface-solid)] px-3 py-2 transition-colors focus-within:border-brand">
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

/* ───────────────────────────── 4. Akademik ───────────────────────────── */
function AcademicSection() {
  const sem = useSemester()
  const { user } = useUser()
  const { flash, badge } = useSaved()
  const [d, setD] = useState<TaskDefaults>(DEFAULT_TASK_DEFAULTS)
  useEffect(() => {
    const t = setTimeout(() => setD(readTaskDefaults()), 0)
    return () => clearTimeout(t)
  }, [])
  const set = (p: Partial<TaskDefaults>) => {
    const next = { ...d, ...p }
    setD(next)
    writeTaskDefaults(next)
    flash()
  }
  return (
    <Section id="akademik" icon={GraduationCap} title="Akademik" desc="Semester aktif dan isian bawaan saat menambah tugas.">
      <Card>
        <Row label="Semester aktif" hint={`Dihitung otomatis dari angkatan ${user.angkatan ?? "—"}. Folder Drive & label jadwal mengikuti semester ini.`}>
          <span className="rounded-pill bg-brand-soft px-3 py-1.5 text-xs font-bold text-brand dark:text-glow">{sem.eyebrow}</span>
          <Link href="/profil" className={btn}>
            Ubah angkatan
          </Link>
        </Row>
      </Card>
      <SemesterDates />
      <Card title="Tugas baru" desc="Isian awal di form “Tambah tugas” · tersimpan di perangkat ini.">
        <div className="mb-3 flex justify-end">{badge}</div>
        <Row label="Deadline bawaan" hint="Berapa hari dari sekarang, dan jam berapa.">
          <select value={d.days} onChange={(e) => set({ days: +e.target.value })} aria-label="Deadline bawaan (hari)" className={cn(inputCls, "pr-7 font-sans")}>
            {[1, 2, 3, 5, 7, 14].map((x) => (
              <option key={x} value={x}>
                {x === 1 ? "Besok" : `${x} hari lagi`}
              </option>
            ))}
          </select>
          <input type="time" value={d.time} onChange={(e) => e.target.value && set({ time: e.target.value })} aria-label="Jam deadline bawaan" className={inputCls} />
        </Row>
        <Row label="Tingkat kesulitan bawaan">
          <div className="flex gap-1.5" role="radiogroup" aria-label="Tingkat kesulitan bawaan">
            {LEVELS.map((l, i) => (
              <button
                key={l}
                role="radio"
                aria-checked={d.level === i}
                onClick={() => set({ level: i as TaskDefaults["level"] })}
                className={cn("rounded-pill border px-3 py-1.5 text-xs font-semibold transition-colors", d.level === i ? "text-strong" : "border-line text-body hover:text-strong")}
                style={d.level === i ? { borderColor: `var(--mk-${LEVEL_TONE[i]})`, background: `color-mix(in oklab, var(--mk-${LEVEL_TONE[i]}) 16%, transparent)` } : undefined}
              >
                {l}
              </button>
            ))}
          </div>
        </Row>
      </Card>
    </Section>
  )
}

/** Masa perkuliahan: drives "Minggu ke-X dari Y" in Jadwal, the .ics export and the Google Calendar recurrence. */
function SemesterDates() {
  const { user, setUser } = useUser()
  const sem = useSemesterDates()
  const online = useBackend()
  const toast = useToast()
  const [start, setStart] = useState(user.semesterStart)
  const [end, setEnd] = useState(user.semesterEnd)
  const [busy, setBusy] = useState(false)
  // follow the account once /api/auth/me answers (or after a reset)
  const [seen, setSeen] = useState(`${user.semesterStart}|${user.semesterEnd}`)
  if (seen !== `${user.semesterStart}|${user.semesterEnd}`) {
    setSeen(`${user.semesterStart}|${user.semesterEnd}`)
    setStart(user.semesterStart)
    setEnd(user.semesterEnd)
  }
  const dirty = start !== user.semesterStart || end !== user.semesterEnd
  const err = !start || !end ? "Isi kedua tanggal." : end <= start ? "Tanggal akhir harus setelah tanggal mulai." : null
  const [y1, m1, d1] = start.split("-").map(Number)
  const [y2, m2, d2] = end.split("-").map(Number)
  const days = err ? 0 : Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 864e5) + 1
  const weeks = Math.ceil(days / 7)

  const save = async (body: { start: string | null; end: string | null }) => {
    if (!online) {
      toast({ tone: "info", title: "Mode demo (offline)", desc: "Masa perkuliahan tidak bisa disimpan tanpa server." })
      return
    }
    setBusy(true)
    try {
      setUser(await api<ApiUser>("/api/profile/semester", { method: "PUT", json: body }))
      toast({ tone: "success", title: body.start ? "Masa perkuliahan disimpan" : "Kembali ke tanggal bawaan", desc: "Jadwal, ekspor .ics, dan Google Calendar mengikuti tanggal ini." })
    } catch (e) {
      toast({ tone: "info", title: "Gagal menyimpan", desc: errorText(e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title="Masa perkuliahan" desc="Dipakai untuk “Minggu ke-… dari …” di Jadwal. Jadwal kuliah hanya tampil di antara dua tanggal ini.">
      <Row label="Mulai kuliah" hint="Hari pertama perkuliahan semester ini.">
        <input type="date" value={start} max={end || undefined} onChange={(e) => setStart(e.target.value)} aria-label="Tanggal mulai kuliah" className={inputCls} />
      </Row>
      <Row label="Akhir kuliah" hint="Hari terakhir perkuliahan (sebelum libur semester).">
        <input type="date" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} aria-label="Tanggal akhir kuliah" className={inputCls} />
      </Row>
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
        <p className={cn("text-xs", err && dirty ? "font-semibold text-mk-rose" : "text-subtle")} role={err && dirty ? "alert" : undefined}>
          {err && dirty ? err : (
            <>
              <span className="num font-semibold text-strong">{weeks}</span> minggu · <span className="num">{days}</span> hari
              {!dirty && !sem.custom && " · masih tanggal bawaan"}
            </>
          )}
        </p>
        <div className="flex gap-2">
          {sem.custom && !dirty && (
            <button type="button" disabled={busy} onClick={() => save({ start: null, end: null })} className={btn}>
              Pakai bawaan
            </button>
          )}
          <motion.button type="button" whileTap={{ scale: 0.95 }} disabled={!dirty || !!err || busy} onClick={() => save({ start, end })} className={cn(btnPrimary, (!dirty || err) && "opacity-50")}>
            {busy ? "Menyimpan…" : "Simpan"}
          </motion.button>
        </div>
      </div>
    </Card>
  )
}

/* ───────────────────────────── Mata kuliah ───────────────────────────── */
function CourseSection() {
  return (
    <Section id="matkul" icon={BookOpen} title="Mata kuliah" desc="Katalog matkul bersama untuk Jadwal, Tugas & My File.">
      <Card title="Daftar mata kuliah" desc="Hapus matkul yang tidak dipakai lagi. Tugas & file-nya tetap aman.">
        <CourseManager btn={btn} />
      </Card>
    </Section>
  )
}

/* ───────────────────────────── 5. Integrasi Google ───────────────────────────── */
function GoogleSection() {
  const g = useGoogle()
  const online = useBackend()
  const toast = useToast()
  const [busy, setBusy] = useState<"drive" | "calendar" | "off" | null>(null)
  const [confirmOff, setConfirmOff] = useState(false)
  const s = g.status
  const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "belum pernah")

  const run = async (k: "drive" | "calendar") => {
    setBusy(k)
    try {
      if (k === "drive") {
        const r = await g.syncDrive()
        toast({ tone: "sync", title: "Drive tersinkron", desc: `${r.uploaded} file disalin${r.failed ? `, ${r.failed} gagal` : ""}.` })
      } else {
        const r = await g.syncCalendar()
        toast({ tone: "sync", title: "Calendar tersinkron", desc: `${r.pushed} dikirim, ${r.updated} diperbarui dari Google.` })
      }
    } catch (e) {
      toast({ tone: "info", title: "Sinkronisasi gagal", desc: errorText(e) })
    } finally {
      setBusy(null)
    }
  }

  const SERVICES: ["drive" | "calendar", string, string, LucideIcon][] = [
    ["drive", "Google Drive", "File My File & lampiran tugas disalin ke folder Academic Tracker.", HardDrive],
    ["calendar", "Google Calendar", "Jadwal kuliah & deadline masuk ke kalender khusus Trackademia.", Calendar],
  ]

  return (
    <Section id="google" icon={Link2} title="Integrasi Google" desc="Drive & Calendar memakai izin minimal: Trackademia hanya melihat file & kalender yang ia buat sendiri.">
      {online === false ? (
        <Card>
          <p className="text-sm text-body">Server Trackademia sedang offline — status Google tidak tersedia.</p>
        </Card>
      ) : s && !s.configured ? (
        <Card>
          <p className="text-sm text-body">
            Google belum dikonfigurasi di server. Isi <code className="num rounded bg-muted px-1 text-xs">GOOGLE_CLIENT_ID</code> &{" "}
            <code className="num rounded bg-muted px-1 text-xs">GOOGLE_CLIENT_SECRET</code> di <code className="num rounded bg-muted px-1 text-xs">backend/.env</code>.
          </p>
        </Card>
      ) : (
        <>
          {s?.email && (
            <Reveal className="flex items-center gap-2 text-xs text-body">
              <span className="size-2 rounded-full bg-mk-emerald shadow-[0_0_8px_var(--mk-emerald)]" /> Terhubung sebagai <b className="text-strong">{s.email}</b>
            </Reveal>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            {SERVICES.map(([k, name, desc, Icon], i) => {
              const svc = s?.[k]
              return (
                <Card key={k} delay={0.05 + i * 0.05}>
                  <div className="flex items-start gap-3">
                    <span className={cn("grid size-10 shrink-0 place-items-center rounded-lg", svc?.connected ? "bg-mk-emerald/15 text-mk-emerald" : "bg-muted text-subtle")}>
                      <Icon className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-sm font-bold text-strong">
                        {name}
                        <span className={cn("rounded-pill px-2 py-0.5 text-[10px] font-bold", svc?.connected ? "bg-mk-emerald/15 text-mk-emerald" : "bg-muted text-subtle")}>
                          {!s ? "Memuat…" : svc?.connected ? "Terhubung" : "Belum terhubung"}
                        </span>
                      </p>
                      <p className="mt-0.5 text-xs text-subtle">{desc}</p>
                      {svc?.connected && <p className="mt-1 text-[11px] text-subtle">Sinkron terakhir: {when(svc.lastSync)}</p>}
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {svc?.connected ? (
                      <>
                        <button disabled={busy !== null} onClick={() => void run(k)} className={btnPrimary}>
                          <RefreshCw className={cn("size-3.5", busy === k && "animate-spin")} /> Sinkron sekarang
                        </button>
                        {svc.url && (
                          <a href={svc.url} target="_blank" rel="noreferrer" className={btn}>
                            <ExternalLink className="size-3.5" /> Buka
                          </a>
                        )}
                      </>
                    ) : (
                      <button disabled={!s} onClick={() => g.connect(k, "/pengaturan#google")} className={btnPrimary}>
                        <Link2 className="size-3.5" /> Hubungkan
                      </button>
                    )}
                  </div>
                </Card>
              )
            })}
          </div>
          {(s?.drive.connected || s?.calendar.connected) && (
            <Card>
              <Row label="Putuskan koneksi Google" hint="Drive & Calendar berhenti tersinkron. File dan kalender di akun Google-mu tetap ada.">
                {confirmOff ? (
                  <>
                    <button onClick={() => setConfirmOff(false)} className={btn}>
                      Batal
                    </button>
                    <button
                      disabled={busy !== null}
                      onClick={async () => {
                        setBusy("off")
                        await g.disconnect()
                        setBusy(null)
                        setConfirmOff(false)
                      }}
                      className={cn(btn, "border-mk-rose/50 text-mk-rose hover:bg-mk-rose/10")}
                    >
                      <Unplug className="size-3.5" /> Ya, putuskan
                    </button>
                  </>
                ) : (
                  <button onClick={() => setConfirmOff(true)} className={cn(btn, "text-mk-rose hover:border-mk-rose/50 hover:bg-mk-rose/10")}>
                    <Unplug className="size-3.5" /> Putuskan
                  </button>
                )}
              </Row>
            </Card>
          )}
        </>
      )}
    </Section>
  )
}

/* ───────────────────────────── 6. Akun & data ───────────────────────────── */
function AccountSection() {
  const { user, logout } = useUser()
  const { tasks } = useTasks()
  const online = useBackend()
  const t = useFocusTimer()
  const toast = useToast()
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)

  // the CSV is built by the backend (GET /api/tasks/export.csv, app/routers/tasks.py)
  const exportCsv = async () => {
    if (!online) {
      toast({ tone: "info", title: "Ekspor butuh server", desc: "Mode demo (offline) tidak bisa membuat file CSV." })
      return
    }
    try {
      const name = await downloadFile("/api/tasks/export.csv", "trackademia-tugas.csv")
      toast({ tone: "success", title: "Tugas diekspor", desc: `${tasks.length} tugas → ${name}` })
    } catch (e) {
      toast({ tone: "info", title: "Ekspor gagal", desc: errorText(e) })
    }
  }

  const clear = async () => {
    setBusy(true)
    try {
      await t.clearLog()
      toast({ tone: "success", title: "Riwayat fokus dihapus" })
      setConfirm(false)
    } catch (e) {
      toast({ tone: "info", title: "Gagal menghapus riwayat", desc: errorText(e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section id="akun" icon={UserRound} title="Akun & data" desc="Profil, ekspor data, dan keluar.">
      <Card>
        <div className="flex flex-wrap items-center gap-3">
          <span className="grid size-12 place-items-center rounded-pill bg-[linear-gradient(135deg,#4F46E5,#38BDF8)] text-sm font-bold text-white">{user.initials}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold text-strong">{user.name}</p>
            <p className="truncate text-xs text-subtle">
              {user.handle ? `@${user.handle} · ` : ""}
              {user.major}
            </p>
          </div>
          <Link href="/profil" className={btn}>
            <UserRound className="size-3.5" /> Ubah profil
          </Link>
        </div>
      </Card>
      <Card title="Data kamu">
        <Row label="Ekspor tugas" hint="Semua tugas beserta progresnya, sebagai file CSV (bisa dibuka di Excel / Google Sheets).">
          <button onClick={exportCsv} disabled={!tasks.length} className={btn}>
            <FileSpreadsheet className="size-3.5" /> Unduh CSV
          </button>
        </Row>
        <Row label="Ekspor jadwal kuliah" hint="File .ics untuk Google Calendar, Apple Calendar, atau Outlook — tersedia di halaman Jadwal.">
          <Link href="/jadwal" className={btn}>
            <Download className="size-3.5" /> Ke Jadwal
          </Link>
        </Row>
        <Row label="Hapus riwayat sesi fokus" hint={`${t.log.length} sesi tercatat. Statistik fokus & Semester Wrapped ikut kosong. Tidak bisa dibatalkan.`}>
          {confirm ? (
            <>
              <button onClick={() => setConfirm(false)} className={btn}>
                Batal
              </button>
              <button disabled={busy} onClick={() => void clear()} className={cn(btn, "border-mk-rose/50 text-mk-rose hover:bg-mk-rose/10")}>
                <Trash2 className="size-3.5" /> Ya, hapus semua
              </button>
            </>
          ) : (
            <button disabled={!t.log.length} onClick={() => setConfirm(true)} className={cn(btn, "text-mk-rose hover:border-mk-rose/50 hover:bg-mk-rose/10")}>
              <Trash2 className="size-3.5" /> Hapus
            </button>
          )}
        </Row>
      </Card>
      <Card>
        <Row label="Keluar" hint="Keluar dari Trackademia di perangkat ini.">
          <button onClick={() => void logout()} className={cn(btn, "text-mk-rose hover:border-mk-rose/50 hover:bg-mk-rose/10")}>
            <LogOut className="size-3.5" /> Keluar
          </button>
        </Row>
      </Card>
      <p className="flex items-center justify-center gap-1.5 pt-2 text-[11px] text-subtle">
        <Sparkles className="size-3" /> Trackademia · dibuat untuk mahasiswa UI
      </p>
    </Section>
  )
}
