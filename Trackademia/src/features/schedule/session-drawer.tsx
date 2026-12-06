"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import { AnimatePresence, motion } from "motion/react"
import { AlertTriangle, BellRing, CalendarCheck2, CalendarDays, Clock3, FolderOpen, GraduationCap, ListTodo, MapPin, Pencil, Trash2, UserRound, X } from "lucide-react"
import { EASE } from "@/components/shared/primitives"
import { courseLine, useSchedCatalog } from "./catalog"
import { useGoogle } from "@/components/shared/google"
import { INITIAL_FILES } from "@/features/my-file/data"
import { useFocusTrap } from "@/hooks/use-focus-trap"
import { cn } from "@/lib/utils"
import { TypeChip } from "./day-agenda"
import { DAYS, RELATED_TASKS, REMINDERS, fmtCountdown, fmtDuration, fmtEventDate, fmtRange, overlaps, statusOf, type Clock, type Reminder, type Session } from "./data"

type Props = {
  session: Session | null
  open: boolean
  sessions: Session[]
  clock: Clock | null
  /** the real current clock + today's date ("YYYY-MM-DD"): a kegiatan is live only on its own date */
  nowClock?: Clock | null
  today?: string | null
  onClose: () => void
  onEdit: (s: Session) => void
  onDelete: (s: Session) => void
  onUpdate: (id: string, patch: Partial<Session>) => void
}

/** Slide-over detail for one class session (no page reload — Design Brief "context preservation"). */
export function SessionDrawer({ session, open, sessions, clock, nowClock, today, onClose, onEdit, onDelete, onUpdate }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useFocusTrap(open, ref, onClose)

  return (
    <AnimatePresence>
      {open && session && (
        <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-labelledby="session-title">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="absolute inset-0 bg-[#040711]/55 backdrop-blur-sm" />
          <motion.div
            ref={ref}
            initial={{ x: "100%", opacity: 0.6 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "100%", opacity: 0.6 }}
            transition={{ type: "spring", stiffness: 300, damping: 34 }}
            className="surface absolute inset-y-0 right-0 flex w-full max-w-md flex-col overflow-hidden sm:inset-y-3 sm:right-3 sm:rounded-xl"
          >
            <Body key={session.id} s={session} sessions={sessions} clock={s0(session, clock, nowClock, today)} today={today} onClose={onClose} onEdit={onEdit} onDelete={onDelete} onUpdate={onUpdate} />
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}

/** a kegiatan only follows the clock on its own date */
const s0 = (s: Session, clock: Clock | null, nowClock: Clock | null | undefined, today: string | null | undefined) =>
  s.date ? (s.date === today ? (nowClock ?? null) : null) : clock

function Body({ s, sessions, clock, today, onClose, onEdit, onDelete, onUpdate }: Omit<Props, "session" | "open"> & { s: Session }) {
  const google = useGoogle()
  const gLive = google.status !== null
  const calConnected = !!google.status?.calendar.connected
  const { ofSession } = useSchedCatalog()
  const [confirm, setConfirm] = useState(false)
  const c = ofSession(s)
  const color = c.color
  const st = statusOf(s, clock)
  const clashes = sessions.filter((o) => o.id !== s.id && overlaps(o, s))
  const event = !!c.event
  const tasks = event ? [] : (RELATED_TASKS[s.subject] ?? [])
  const files = event ? 0 : INITIAL_FILES.filter((f) => f.subject === s.subject).length
  const status =
    clock?.day === s.day
      ? st === "live"
        ? { label: `Sedang berlangsung · sisa ${fmtCountdown(s.end - clock.min)}`, tone: "rose" }
        : st === "past"
          ? { label: "Sudah selesai hari ini", tone: "emerald" }
          : { label: `Mulai dalam ${fmtCountdown(s.start - clock.min)}`, tone: "cobalt" }
      : s.date
        ? { label: `${fmtEventDate(s.date)}${today && s.date < today ? " · sudah lewat" : " · sekali"}`, tone: today && s.date < today ? "emerald" : "cobalt" }
        : { label: `Setiap ${DAYS[s.day]}`, tone: "cobalt" }

  const item = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } } }

  return (
    <>
      {/* header band */}
      <div className="relative isolate overflow-hidden p-5 pb-6">
        <div aria-hidden className="absolute inset-0 -z-10" style={{ background: `linear-gradient(135deg, color-mix(in oklab, ${color} 30%, var(--bg-surface-solid)), var(--bg-surface-solid) 75%)` }} />
        <motion.div aria-hidden className="absolute -top-20 -right-10 -z-10 size-56 rounded-full opacity-50 blur-3xl" style={{ background: color }} animate={{ scale: [1, 1.15, 1] }} transition={{ repeat: Infinity, duration: 6, ease: "easeInOut" }} />
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <TypeChip s={s} />
            <span className="num text-[11px] font-semibold text-subtle">
              {event ? "Bukan jadwal kuliah" : courseLine(c) || "Matkul kustom"}
            </span>
          </div>
          <motion.button whileTap={{ scale: 0.88 }} onClick={onClose} aria-label="Tutup" className="grid size-9 shrink-0 place-items-center rounded-pill border border-line bg-[var(--bg-surface-solid)] text-strong hover:bg-muted">
            <X className="size-4" />
          </motion.button>
        </div>
        <motion.h2 id="session-title" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE, delay: 0.1 }} className="mt-4 text-2xl leading-tight font-extrabold tracking-[-0.03em] text-strong">
          {c.name}
        </motion.h2>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }} className="mt-2 flex items-center gap-2 text-sm text-body">
          <CalendarDays className="size-4 text-subtle" /> {DAYS[s.day]} · <span className="num font-semibold text-strong">{fmtRange(s)}</span>
          <span className="text-subtle">({fmtDuration(s.end - s.start)})</span>
        </motion.p>
        <motion.span
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.3, ease: EASE }}
          className="num mt-3 inline-flex items-center gap-1.5 rounded-pill px-2.5 py-1 text-[11px] font-semibold"
          style={{ color: `var(--mk-${status.tone})`, background: `color-mix(in oklab, var(--mk-${status.tone}) 13%, transparent)` }}
        >
          <span className={cn("size-1.5 rounded-full", st === "live" && "animate-pulse")} style={{ background: `var(--mk-${status.tone})` }} />
          {status.label}
        </motion.span>
      </div>

      <motion.div className="flex-1 space-y-5 overflow-y-auto p-5" initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06, delayChildren: 0.15 } } }}>
        <AnimatePresence>
          {clashes.length > 0 && (
            <motion.div variants={item} exit={{ opacity: 0, height: 0 }} className="flex gap-3 rounded-lg border border-mk-rose/40 bg-mk-rose/8 p-3.5">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-mk-rose" />
              <div className="text-xs leading-relaxed text-body">
                <p className="font-bold text-strong">Jadwal bentrok</p>
                {clashes.map((o) => (
                  <p key={o.id}>
                    {ofSession(o).name} ({o.type}) · <span className="num">{fmtRange(o)}</span>
                  </p>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.dl variants={item} className="grid grid-cols-2 gap-2">
          <Info icon={MapPin} label={event ? "Tempat" : "Ruang"} value={s.room} wide />
          {!event && <Info icon={UserRound} label="Dosen" value={c.lecturer || "—"} wide />}
          {!event && <Info icon={GraduationCap} label="Bobot" value={c.sks ? `${c.sks} SKS` : "—"} />}
          <Info icon={Clock3} label="Durasi" value={fmtDuration(s.end - s.start)} wide={event} />
        </motion.dl>

        {s.note && (
          <motion.div variants={item} className="rounded-lg border-l-[3px] bg-muted p-3.5 text-sm leading-relaxed text-body" style={{ borderColor: color }}>
            {s.note}
          </motion.div>
        )}

        {/* reminder */}
        <motion.section variants={item}>
          <h3 className="flex items-center gap-2 text-xs font-bold tracking-wide text-subtle uppercase">
            <BellRing className="size-3.5" /> Pengingat sebelum {event ? "kegiatan" : "kelas"}
          </h3>
          <div role="radiogroup" aria-label="Pengingat" className="mt-2 flex flex-wrap gap-1.5">
            {REMINDERS.map((r) => (
              <ReminderChip key={r} r={r} group="detail" active={s.reminder === r} onClick={() => onUpdate(s.id, { reminder: r })} />
            ))}
          </div>
        </motion.section>

        {/* google calendar */}
        <motion.section variants={item} className="flex items-center gap-3 rounded-lg border border-line p-3.5">
          <span className={cn("grid size-9 shrink-0 place-items-center rounded-md transition-colors", s.synced ? "bg-mk-emerald/14 text-mk-emerald" : "bg-muted text-subtle")}>
            <CalendarCheck2 className="size-[18px]" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-sm font-semibold text-strong">
              Google Calendar
              {gLive && calConnected && google.status?.calendar.url && (
                <a href={google.status.calendar.url} target="_blank" rel="noopener noreferrer" className="text-[11px] font-semibold text-brand hover:underline dark:text-glow">
                  Buka
                </a>
              )}
            </p>
            <p className="text-[11px] text-subtle">
              {!gLive
                ? s.synced
                  ? "Muncul berulang tiap minggu di kalendermu."
                  : "Belum disinkronkan."
                : !calConnected
                  ? s.synced
                    ? "Akan muncul setelah Google Calendar terhubung."
                    : "Tidak disinkronkan."
                  : s.synced
                    ? s.gcalLinked
                      ? "Ada di kalender “Trackademia — Jadwal Kuliah”, berulang tiap minggu."
                      : "Menunggu sinkron…"
                    : "Tidak disinkronkan."}
            </p>
            {gLive && !calConnected && (
              <button type="button" onClick={() => google.connect("calendar", "/jadwal")} className="mt-1 text-[11px] font-semibold text-brand hover:underline dark:text-glow">
                Hubungkan Google Calendar
              </button>
            )}
          </div>
          <Switch on={s.synced} label="Sinkron ke Google Calendar" onChange={(v) => onUpdate(s.id, { synced: v })} />
        </motion.section>

        {/* related (a kegiatan has no matkul, so no tugas / file materi) */}
        {!event && (
        <motion.section variants={item}>
          <h3 className="flex items-center gap-2 text-xs font-bold tracking-wide text-subtle uppercase">
            <ListTodo className="size-3.5" /> Tugas terkait
          </h3>
          {tasks.length ? (
            <ul className="mt-2 space-y-2">
              {tasks.map((t) => (
                <li key={t.title} className="rounded-lg border border-line p-3">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate font-semibold text-strong">{t.title}</span>
                    <span className="num shrink-0 text-[11px] text-subtle">{t.due}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
                      <motion.div className="h-full rounded-full" style={{ background: color }} initial={{ width: 0 }} animate={{ width: `${t.pct}%` }} transition={{ duration: 0.9, ease: EASE, delay: 0.4 }} />
                    </div>
                    <span className="num text-[11px] font-semibold text-body">{t.pct}%</span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-subtle">Tidak ada tugas aktif untuk matkul ini.</p>
          )}
          <Link href="/my-file" className="mt-3 flex items-center gap-2 rounded-lg border border-line p-3 text-sm font-semibold text-strong transition-colors hover:border-brand/40 hover:bg-brand-soft">
            <FolderOpen className="size-4 text-brand dark:text-glow" />
            <span className="flex-1">File materi</span>
            <span className="num rounded-pill bg-brand-soft px-2 text-[11px] text-brand dark:text-glow">{files}</span>
          </Link>
        </motion.section>
        )}
      </motion.div>

      {/* footer */}
      <div className="flex gap-2 border-t border-line p-4">
        <motion.button whileTap={{ scale: 0.96 }} onClick={() => onEdit(s)} className="flex h-11 flex-1 items-center justify-center gap-2 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] text-sm font-semibold text-white shadow-[0_12px_28px_-12px_rgba(37,99,235,0.9)]">
          <Pencil className="size-4" /> Ubah jadwal
        </motion.button>
        <motion.button
          layout
          whileTap={{ scale: 0.96 }}
          onClick={() => (confirm ? onDelete(s) : setConfirm(true))}
          onBlur={() => setConfirm(false)}
          aria-label={confirm ? "Konfirmasi hapus jadwal" : "Hapus jadwal"}
          className={cn("flex h-11 items-center justify-center gap-2 rounded-pill border px-4 text-sm font-semibold transition-colors", confirm ? "border-mk-rose bg-mk-rose text-white" : "border-line text-mk-rose hover:bg-mk-rose/10")}
        >
          <Trash2 className="size-4" />
          <AnimatePresence initial={false}>
            {confirm && (
              <motion.span initial={{ opacity: 0, width: 0 }} animate={{ opacity: 1, width: "auto" }} exit={{ opacity: 0, width: 0 }} className="overflow-hidden whitespace-nowrap">
                Yakin hapus?
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>
      </div>
    </>
  )
}

function Info({ icon: Icon, label, value, wide }: { icon: typeof MapPin; label: string; value: string; wide?: boolean }) {
  return (
    <div className={cn("rounded-lg border border-line p-3", wide && "col-span-2 sm:col-span-1")}>
      <dt className="flex items-center gap-1.5 text-[11px] text-subtle">
        <Icon className="size-3.5" /> {label}
      </dt>
      <dd className="mt-1 truncate text-sm font-semibold text-strong" title={value}>
        {value}
      </dd>
    </div>
  )
}

export function ReminderChip({ r, active, onClick, group }: { r: Reminder; active: boolean; onClick: () => void; group: string }) {
  return (
    <motion.button
      type="button"
      role="radio"
      aria-checked={active}
      whileTap={{ scale: 0.92 }}
      onClick={onClick}
      className={cn("relative h-8 rounded-pill px-3 text-xs font-semibold transition-colors", active ? "text-white" : "border border-line text-body hover:text-strong")}
    >
      {active && <motion.span layoutId={`rem-${group}`} className="absolute inset-0 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)]" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
      <span className="num relative">{r ? `${r} mnt` : "Mati"}</span>
    </motion.button>
  )
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cn("relative h-6 w-11 shrink-0 rounded-pill transition-colors duration-300", on ? "bg-mk-emerald" : "bg-line")}
    >
      <motion.span layout transition={{ type: "spring", stiffness: 600, damping: 32 }} className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow-[0_2px_6px_rgba(4,7,17,0.3)]", on ? "right-0.5" : "left-0.5")} />
    </button>
  )
}
