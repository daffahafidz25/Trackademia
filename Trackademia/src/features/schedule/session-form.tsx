"use client"

import { useRef, useState, type ReactNode } from "react"
import { AnimatePresence, motion } from "motion/react"
import { AlertTriangle, BookPlus, CalendarHeart, Check, MapPin, Plus, Repeat, Shapes, StickyNote, X } from "lucide-react"
import { EASE } from "@/components/shared/primitives"
import { AddLabelPanel } from "@/components/shared/add-label-panel"
import { TONES, TONE_LABEL, nextTone, toneVar, type Tone } from "@/components/shared/courses"
import { useToast } from "@/components/shared/toast"
import { EVENT_TYPE, useSchedCatalog } from "./catalog"
import { useFocusTrap } from "@/hooks/use-focus-trap"
import { cn } from "@/lib/utils"
import { ReminderChip, Switch } from "./session-drawer"
import { CourseEditAccordion } from "./course-edit"
import { DAY_END, DAY_START, DAYS, DAYS_SHORT, WEEK, REMINDERS, fmt, fmtDuration, fmtEventDate, fmtRange, isoDay, overlaps, parseTime, type DayIndex, type Session } from "./data"

export type Draft = Omit<Session, "id"> & { id?: string }

/** `dates` = the 7 dates of the week on screen, so a new kegiatan starts on the date that was clicked */
export const blankDraft = (p: Partial<Draft> = {}, dates?: Date[] | null): Draft => ({
  subject: "kalkulus",
  type: "Kuliah",
  day: 0,
  start: 8 * 60,
  end: 9 * 60 + 40,
  room: "",
  reminder: 15,
  synced: true,
  date: dates ? isoDay(dates[p.day ?? 0]) : undefined,
  ...p,
})

/** weekday (0 = Senin) of a "YYYY-MM-DD" date */
const weekdayOf = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  return ((new Date(y, m - 1, d).getDay() + 6) % 7) as DayIndex
}
const ISO = /^\d{4}-\d{2}-\d{2}$/

const DURATIONS = [50, 100, 150]
const MAX_TITLE = 60
const BLANK_META = { fullName: "", code: "", sks: "", lecturer: "", klass: "", room: "" }

function MetaInput({ label, value, onChange, placeholder, mono, className, inputMode, maxLength = 48 }: { label: string; value: string; onChange: (v: string) => void; placeholder: string; mono?: boolean; className?: string; inputMode?: "numeric"; maxLength?: number }) {
  return (
    <label className={cn("flex flex-col gap-1", className)}>
      <span className="text-[10px] font-semibold text-subtle">{label}</span>
      <input
        value={value}
        inputMode={inputMode}
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
        placeholder={placeholder}
        className={cn("h-9 w-full min-w-0 rounded-md border border-line bg-[var(--bg-surface-solid)] px-2.5 text-xs text-strong outline-none placeholder:text-subtle focus:border-brand", mono && "num")}
      />
    </label>
  )
}

/** Add / edit class drawer with live preview and clash detection. */
export function SessionForm({ draft, sessions, onClose, onSave }: { draft: Draft | null; sessions: Session[]; onClose: () => void; onSave: (d: Draft) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useFocusTrap(!!draft, ref, onClose)
  return (
    <AnimatePresence>
      {draft && (
        <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-labelledby="form-title">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="absolute inset-0 bg-[#040711]/55 backdrop-blur-sm" />
          <motion.div
            ref={ref}
            initial={{ x: "100%", opacity: 0.6 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "100%", opacity: 0.6 }}
            transition={{ type: "spring", stiffness: 300, damping: 34 }}
            className="surface absolute inset-y-0 right-0 flex w-full max-w-lg flex-col overflow-hidden sm:inset-y-3 sm:right-3 sm:rounded-xl"
          >
            <Form initial={draft} sessions={sessions} onClose={onClose} onSave={onSave} />
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}

function Form({ initial, sessions, onClose, onSave }: { initial: Draft; sessions: Session[]; onClose: () => void; onSave: (d: Draft) => void }) {
  const { courses, ofSession, types, addCourse, removeCourse, addType, removeType } = useSchedCatalog()
  const toast = useToast()
  const [adding, setAdding] = useState<null | "course" | "type">(null)
  const [meta, setMeta] = useState(BLANK_META)
  // a fresh account has no matkul yet: never preselect a key that doesn't exist
  const [d, setD] = useState<Draft>(() => {
    const subject = courses.some((x) => x.key === initial.subject) ? initial.subject : (courses[0]?.key ?? "")
    // a new jadwal starts in the matkul's usual ruang (if it has one)
    const room = initial.room || (!initial.id && courses.find((x) => x.key === subject)?.room) || ""
    return { ...initial, subject, room }
  })
  const [startStr, setStartStr] = useState(fmt(initial.start))
  const [endStr, setEndStr] = useState(fmt(initial.end))
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }))
  const editing = !!initial.id
  // "Bukan jadwal kuliah": a kegiatan has its own name + color and no matkul / jenis pertemuan
  const [event, setEvent] = useState(!!initial.id && !initial.subject)
  const [title, setTitle] = useState(initial.title ?? "")
  const [tone, setTone] = useState<Tone>(initial.tone ?? "amber")
  // a kegiatan happens once, on this date; a kuliah repeats every week on `d.day`
  const [date, setDate] = useState(initial.date ?? "")
  // "Ulangi tiap minggu": a kegiatan without a date repeats on `d.day`, like a kuliah
  const [repeat, setRepeat] = useState(!!initial.id && !initial.subject && !initial.date)
  const once = event && !repeat
  const dateOk = ISO.test(date)
  const day = once && dateOk ? weekdayOf(date) : d.day
  const toggleRepeat = (on: boolean) => {
    setRepeat(on)
    if (on && dateOk) set({ day: weekdayOf(date) }) // keep the weekday of the chosen date
  }

  const start = parseTime(startStr)
  const end = parseTime(endStr)
  const timeErr = Number.isNaN(start) || Number.isNaN(end) ? "Isi jam mulai & selesai." : end <= start ? "Jam selesai harus setelah jam mulai." : start < DAY_START || end > DAY_END ? `Jam ${event ? "kegiatan" : "kuliah"} antara ${fmt(DAY_START)}–${fmt(DAY_END)}.` : null
  const roomErr = !d.room.trim() ? (event ? "Tempat wajib diisi." : "Ruang wajib diisi.") : null
  const hasCourse = courses.some((x) => x.key === d.subject)
  const subjectErr = event || hasCourse ? null : "Pilih mata kuliah, tambahkan lewat Matkul baru, atau aktifkan Bukan jadwal kuliah."
  const titleErr = !event ? null : !title.trim() ? "Isi nama kegiatan." : title.trim().length > MAX_TITLE ? `Nama kegiatan maksimal ${MAX_TITLE} karakter.` : null
  const dateErr = once && !dateOk ? "Pilih tanggal kegiatan." : null
  const valid = !timeErr && !roomErr && !subjectErr && !titleErr && !dateErr
  const probe = { day, date: once && dateOk ? date : undefined, start: Number.isNaN(start) ? 0 : start, end: Number.isNaN(end) ? 0 : end }
  const clashes = timeErr ? [] : sessions.filter((o) => o.id !== d.id && overlaps(o, probe))
  const rooms = Array.from(new Set(sessions.map((s) => s.room))).sort()
  const c = ofSession(d)
  const color = event ? toneVar(tone) : c.color
  const typeLabel = event ? EVENT_TYPE : d.type
  const previewName = event ? title.trim() || "Nama kegiatan" : hasCourse ? c.name : "Pilih mata kuliah"
  const [touched, setTouched] = useState(false)

  const setDuration = (min: number) => {
    if (Number.isNaN(start)) return
    setEndStr(fmt(Math.min(start + min, DAY_END)))
  }
  const submit = () => {
    setTouched(true)
    if (!valid) return
    const base = { ...d, day, start, end, room: d.room.trim(), note: d.note?.trim() || undefined }
    onSave(event ? { ...base, subject: "", type: EVENT_TYPE, title: title.trim(), tone, date: once ? date : undefined } : { ...base, type: d.type === EVENT_TYPE ? (types[0]?.name ?? "Kuliah") : d.type, title: undefined, tone: undefined, date: undefined })
  }

  return (
    <>
      <div className="flex items-center justify-between border-b border-line p-5">
        <div>
          <h2 id="form-title" className="text-lg font-bold tracking-tight text-strong">
            {editing ? "Ubah jadwal" : "Tambah jadwal"}
          </h2>
          <p className="text-xs text-subtle">{once ? "Kegiatan sekali pada tanggal yang dipilih" : "Berulang setiap minggu sampai akhir semester"} · otomatis dicek bentrok.</p>
        </div>
        <motion.button whileTap={{ scale: 0.88 }} onClick={onClose} aria-label="Tutup" className="grid size-9 place-items-center rounded-pill border border-line text-strong hover:bg-muted">
          <X className="size-4" />
        </motion.button>
      </div>

      <motion.form
        id="session-form"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
        className="flex-1 space-y-6 overflow-y-auto p-5"
        initial="hidden"
        animate="show"
        variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06, delayChildren: 0.12 } } }}
      >
        {/* live preview */}
        <motion.div variants={step} className="relative overflow-hidden rounded-lg border border-line p-4" style={{ background: `linear-gradient(120deg, color-mix(in oklab, ${color} 18%, var(--bg-surface-solid)), var(--bg-surface-solid) 70%)` }}>
          <motion.span aria-hidden layout className="absolute inset-y-0 left-0 w-1" style={{ background: color }} />
          <p className="text-[10px] font-bold tracking-[0.12em] text-subtle uppercase">Pratinjau</p>
          <AnimatePresence mode="wait" initial={false}>
            <motion.p key={event ? "event" : d.subject} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }} className="mt-1 text-lg font-bold tracking-tight text-strong">
              {previewName} <span className="text-sm font-semibold text-subtle">· {typeLabel}</span>
            </motion.p>
          </AnimatePresence>
          <p className="mt-1 text-sm text-body">
            {once ? (dateOk ? fmtEventDate(date) : "Pilih tanggal") : `Setiap ${DAYS[d.day]}`} · <span className="num font-semibold text-strong">{timeErr ? "--:--" : fmtRange({ start, end })}</span>
            {!timeErr && <span className="text-subtle"> ({fmtDuration(end - start)})</span>}
            {d.room && <span className="text-subtle"> · {d.room}</span>}
          </p>
        </motion.div>

        <motion.label variants={step} className={cn("flex cursor-pointer items-center gap-3 rounded-lg border p-3.5 transition-colors duration-300", event ? "border-transparent" : "border-line hover:border-brand/30")} style={event ? { background: `color-mix(in oklab, ${color} 12%, var(--bg-surface-solid))`, boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${color} 45%, transparent)` } : undefined}>
          <motion.span animate={{ rotate: event ? 0 : -8, scale: event ? 1 : 0.92 }} transition={{ type: "spring", stiffness: 420, damping: 22 }} className="grid size-9 shrink-0 place-items-center rounded-md text-white transition-colors duration-300" style={{ background: event ? `linear-gradient(135deg, ${color}, color-mix(in oklab, ${color} 55%, white))` : "var(--text-subtle)" }}>
            <CalendarHeart className="size-4" />
          </motion.span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-strong">Bukan jadwal kuliah</span>
            <span className="block text-[11px] leading-snug text-subtle">Rapat, organisasi, les, kerja part-time — tanpa matkul, tidak dihitung ke SKS.</span>
          </span>
          <Switch on={event} label="Bukan jadwal kuliah" onChange={setEvent} />
        </motion.label>

        <AnimatePresence mode="wait" initial={false}>
          {event ? (
            <motion.fieldset key="event" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.28, ease: EASE }}>
              <Legend htmlFor="event-title">Nama kegiatan</Legend>
              <div className="relative mt-2">
                <input
                  id="event-title"
                  value={title}
                  maxLength={MAX_TITLE + 8}
                  autoFocus={!editing}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="mis. Rapat BEM, Latihan UKM"
                  aria-invalid={!!(titleErr && touched)}
                  className={cn("h-11 w-full rounded-md border bg-[var(--bg-surface-solid)] pr-14 pl-3 text-sm text-strong outline-none placeholder:text-subtle focus:border-brand", titleErr && touched ? "border-mk-rose" : "border-line")}
                />
                <span className={cn("num pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[10px]", title.trim().length > MAX_TITLE ? "text-mk-rose" : "text-subtle")}>
                  {title.trim().length}/{MAX_TITLE}
                </span>
              </div>
              {titleErr && touched && (
                <p role="alert" className="mt-1.5 text-xs font-semibold text-mk-rose">
                  {titleErr}
                </p>
              )}
              <p className="mt-3 text-[11px] font-semibold text-subtle">Warna</p>
              <div className="mt-1.5 flex flex-wrap gap-2" role="radiogroup" aria-label="Warna kegiatan">
                {TONES.map((t) => (
                  <motion.button type="button" key={t} role="radio" aria-checked={tone === t} aria-label={TONE_LABEL[t]} title={TONE_LABEL[t]} whileTap={{ scale: 0.85 }} whileHover={{ scale: 1.12 }} onClick={() => setTone(t)} className="relative grid size-8 place-items-center rounded-pill" style={{ background: toneVar(t) }}>
                    {tone === t && (
                      <motion.span layoutId="event-tone" className="absolute -inset-1 rounded-pill border-2" style={{ borderColor: toneVar(t) }} transition={{ type: "spring", stiffness: 460, damping: 30 }} />
                    )}
                    {tone === t && <Check className="relative size-3.5 text-white" />}
                  </motion.button>
                ))}
              </div>
              <p className="mt-2.5 text-[11px] text-subtle">Tetap muncul di grid & dicek bentrok, tapi tidak membuat folder matkul di My File.</p>
            </motion.fieldset>
          ) : (
        <motion.div key="class" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.28, ease: EASE }} className="space-y-6">
        <fieldset>
          <Legend>Mata kuliah</Legend>
          <motion.div layout className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            <AnimatePresence initial={false}>
              {courses.map((k) => {
                const on = d.subject === k.key
                const removable = k.custom && !sessions.some((s) => s.subject === k.key) && !on
                return (
                  <motion.div key={k.key} layout initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} transition={{ type: "spring", stiffness: 420, damping: 30 }} className="relative">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.95 }}
                      onClick={() => set({ subject: k.key, ...(!d.room.trim() || d.room === c.room ? { room: k.room } : {}) })}
                      aria-pressed={on}
                      className={cn("flex h-10 w-full items-center gap-2 rounded-md border px-2.5 text-left text-xs font-semibold transition-colors", on ? "text-strong" : "border-line text-body hover:border-brand/30", removable && "pr-7")}
                      style={on ? { borderColor: k.color, background: `color-mix(in oklab, ${k.color} 14%, transparent)` } : undefined}
                    >
                      <span className="size-2 shrink-0 rounded-full" style={{ background: k.color }} />
                      <span className="truncate" title={k.name}>
                        {k.short}
                      </span>
                      {on && <Check className="ml-auto size-3.5 shrink-0" style={{ color: k.color }} />}
                    </motion.button>
                    {removable && (
                      <button type="button" onClick={() => removeCourse(k.key)} aria-label={`Hapus mata kuliah ${k.short}`} className="absolute top-1/2 right-1.5 grid size-5 -translate-y-1/2 place-items-center rounded-pill text-subtle hover:bg-mk-rose/15 hover:text-mk-rose">
                        <X className="size-3" />
                      </button>
                    )}
                  </motion.div>
                )
              })}
            </AnimatePresence>
            {adding !== "course" && (
              <motion.button type="button" layout whileTap={{ scale: 0.95 }} onClick={() => setAdding("course")} className="flex h-10 items-center justify-center gap-1.5 rounded-md border border-dashed border-brand/40 px-2.5 text-xs font-semibold text-brand transition-colors hover:border-brand hover:bg-brand-soft dark:border-glow/40 dark:text-glow">
                <Plus className="size-3.5" /> Matkul baru
              </motion.button>
            )}
          </motion.div>
          <AnimatePresence initial={false}>
            {adding === "course" && (
              <AddLabelPanel
                key="add-course"
                icon={BookPlus}
                title="Tambah mata kuliah"
                hint="Juga muncul di My File sebagai folder baru."
                placeholder="Nama singkat, mis. Sistem Operasi"
                defaultTone={nextTone(courses.map((x) => x.color))}
                onCancel={() => setAdding(null)}
                onSubmit={(name, tone) => {
                  const sks = Number(meta.sks)
                  const r = addCourse({ name, tone, fullName: meta.fullName.trim() || undefined, code: meta.code.trim() || undefined, sks: sks > 0 ? sks : undefined, lecturer: meta.lecturer.trim() || undefined, klass: meta.klass.trim() || undefined, room: meta.room.trim() || undefined })
                  if (r.ok) {
                    set({ subject: r.value, ...(meta.room.trim() && !d.room.trim() ? { room: meta.room.trim() } : {}) })
                    setAdding(null)
                    setMeta(BLANK_META)
                    toast({ tone: "success", title: "Mata kuliah ditambahkan", desc: `“${name.trim()}” siap dipakai di Jadwal & My File.` })
                  }
                  return r
                }}
              >
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <MetaInput className="col-span-2" label="Nama lengkap" placeholder="mis. Sistem Operasi Lanjut" value={meta.fullName} onChange={(v) => setMeta((m) => ({ ...m, fullName: v }))} />
                  <MetaInput label="Kode" placeholder="CSGE602055" value={meta.code} onChange={(v) => setMeta((m) => ({ ...m, code: v }))} mono />
                  <MetaInput label="SKS" placeholder="3" value={meta.sks} onChange={(v) => setMeta((m) => ({ ...m, sks: v.replace(/\D/g, "").slice(0, 1) }))} mono inputMode="numeric" />
                  <MetaInput label="Dosen" placeholder="Nama dosen" value={meta.lecturer} onChange={(v) => setMeta((m) => ({ ...m, lecturer: v }))} />
                  <MetaInput label="Kelas" placeholder="Kelas A" value={meta.klass} onChange={(v) => setMeta((m) => ({ ...m, klass: v }))} />
                  <MetaInput className="col-span-2" label="Ruang" placeholder="mis. A2.51 (Gedbar)" value={meta.room} maxLength={64} onChange={(v) => setMeta((m) => ({ ...m, room: v }))} />
                </div>
                <p className="mt-1.5 text-[10px] text-subtle">Semua detail opsional — bisa dikosongkan.</p>
              </AddLabelPanel>
            )}
          </AnimatePresence>
          {hasCourse && adding !== "course" && <CourseEditAccordion courseKey={d.subject} onSaved={(room) => room && (!d.room.trim() || d.room === c.room) && set({ room })} />}
          {subjectErr && touched && adding !== "course" && (
            <p role="alert" className="mt-2 text-xs font-semibold text-mk-rose">
              {subjectErr}
            </p>
          )}
          {adding !== "course" && hasCourse && (
            <p className="num mt-2 text-[11px] text-subtle">{[c.code, c.sks ? `${c.sks} SKS` : "", c.klass, c.room, c.lecturer].filter(Boolean).join(" · ") || "Matkul kustom · tanpa detail tambahan"}</p>
          )}
        </fieldset>

        <fieldset>
          <Legend>Jenis pertemuan</Legend>
          <motion.div layout className="mt-2 flex flex-wrap gap-1 rounded-lg bg-muted p-1">
            {types.map((t) => {
              const on = d.type === t.name
              const removable = t.custom && !on && !sessions.some((s) => s.type === t.name)
              return (
                <motion.div key={t.name} layout initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className="relative flex min-w-[22%] flex-1">
                  <button type="button" onClick={() => set({ type: t.name })} aria-pressed={on} className={cn("relative h-9 flex-1 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap transition-colors", on ? "text-strong" : "text-body hover:text-strong", removable && "pr-6")}>
                    {on && <motion.span layoutId="type-pill" className="absolute inset-0 rounded-md bg-[var(--bg-surface-solid)] shadow-[var(--shadow-glass)]" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                    <span className="relative">{t.name}</span>
                  </button>
                  {removable && (
                    <button type="button" onClick={() => removeType(t.name)} aria-label={`Hapus jenis ${t.name}`} className="absolute top-1/2 right-1 grid size-5 -translate-y-1/2 place-items-center rounded-pill text-subtle hover:bg-mk-rose/15 hover:text-mk-rose">
                      <X className="size-3" />
                    </button>
                  )}
                </motion.div>
              )
            })}
            {adding !== "type" && (
              <motion.button type="button" layout whileTap={{ scale: 0.95 }} onClick={() => setAdding("type")} className="flex h-9 min-w-[22%] flex-1 items-center justify-center gap-1 rounded-md border border-dashed border-brand/40 px-2.5 text-xs font-semibold whitespace-nowrap text-brand hover:bg-brand-soft dark:border-glow/40 dark:text-glow">
                <Plus className="size-3.5" /> Jenis baru
              </motion.button>
            )}
          </motion.div>
          <AnimatePresence initial={false}>
            {adding === "type" && (
              <AddLabelPanel
                key="add-type"
                icon={Shapes}
                title="Tambah jenis pertemuan"
                hint="Warna mengikuti mata kuliah. Contoh: Kuis, UTS, Kelas Pengganti."
                placeholder="mis. Kelas Pengganti"
                tones={false}
                defaultTone={nextTone([])}
                onCancel={() => setAdding(null)}
                onSubmit={(name) => {
                  const r = addType(name)
                  if (r.ok) {
                    set({ type: r.value })
                    setAdding(null)
                    toast({ tone: "success", title: "Jenis pertemuan ditambahkan", desc: `“${r.value}” bisa dipilih untuk semua jadwal.` })
                  }
                  return r
                }}
              />
            )}
          </AnimatePresence>
        </fieldset>
        </motion.div>
          )}
        </AnimatePresence>

        {once ? (
        <motion.fieldset key="date" variants={step}>
          <Legend htmlFor="event-date">Tanggal</Legend>
          <input
            id="event-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-invalid={!!(dateErr && touched)}
            className={cn("mt-2 h-11 w-full rounded-md border bg-[var(--bg-surface-solid)] px-3 text-sm font-semibold text-strong outline-none focus:border-brand dark:[color-scheme:dark]", dateErr && touched ? "border-mk-rose" : "border-line")}
          />
          <p className={cn("mt-1.5 text-[11px]", dateErr && touched ? "text-mk-rose" : "text-subtle")}>{dateErr && touched ? dateErr : "Kegiatan hanya muncul pada tanggal ini, tidak berulang."}</p>
        </motion.fieldset>
        ) : (
        <motion.fieldset key="day" variants={step}>
          <Legend>Hari</Legend>
          <div className="mt-2 grid grid-cols-7 gap-1">
            {WEEK.map((i) => (

              <motion.button
                type="button"
                key={i}
                whileTap={{ scale: 0.92 }}
                onClick={() => set({ day: i })}
                aria-pressed={d.day === i}
                aria-label={DAYS[i]}
                className={cn("relative h-10 rounded-md border text-xs font-semibold transition-colors", d.day === i ? "border-transparent text-white" : "border-line text-body hover:border-brand/30")}
              >
                {d.day === i && <motion.span layoutId="form-day" className="absolute inset-0 rounded-md bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)]" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                <span className="relative">{DAYS_SHORT[i]}</span>
              </motion.button>
            ))}
          </div>
        </motion.fieldset>
        )}

        <motion.fieldset variants={step}>
          <Legend>Waktu</Legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <TimeField label="Mulai" value={startStr} onChange={setStartStr} />
            <TimeField label="Selesai" value={endStr} onChange={setEndStr} />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-subtle">Durasi cepat:</span>
            {DURATIONS.map((m) => (
              <button type="button" key={m} onClick={() => setDuration(m)} className={cn("num h-7 rounded-pill border px-2.5 text-[11px] font-semibold transition-colors", !timeErr && end - start === m ? "border-brand bg-brand-soft text-brand dark:text-glow" : "border-line text-body hover:border-brand/30")}>
                {fmtDuration(m)}
              </button>
            ))}
          </div>
          <AnimatePresence>
            {timeErr && touched && (
              <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} role="alert" className="mt-2 text-xs font-semibold text-mk-rose">
                {timeErr}
              </motion.p>
            )}
          </AnimatePresence>
          <AnimatePresence>
            {clashes.length > 0 && (
              <motion.div initial={{ opacity: 0, height: 0, marginTop: 0 }} animate={{ opacity: 1, height: "auto", marginTop: 10 }} exit={{ opacity: 0, height: 0, marginTop: 0 }} transition={{ ease: EASE }} className="overflow-hidden" role="status">
                <div className="flex gap-2.5 rounded-lg border border-mk-amber/50 bg-mk-amber/10 p-3 text-xs text-body">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-mk-amber" />
                  <div>
                    <p className="font-bold text-strong">Bentrok dengan {clashes.length} jadwal</p>
                    {clashes.map((o) => (
                      <p key={o.id}>
                        {ofSession(o).name} ({o.type}) · <span className="num">{fmtRange(o)}</span>
                      </p>
                    ))}
                    <p className="mt-1 text-subtle">Tetap bisa disimpan — bloknya akan ditandai merah.</p>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.fieldset>

        {event && <RepeatCheck on={repeat} onChange={toggleRepeat} day={DAYS[day]} color={color} />}

        <motion.fieldset variants={step}>
          <Legend htmlFor="room">{event ? "Tempat" : "Ruang"}</Legend>
          <div className="relative mt-2">
            <MapPin className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-subtle" />
            <input
              id="room"
              list="room-list"
              value={d.room}
              onChange={(e) => set({ room: e.target.value })}
              placeholder="mis. A2.51 (Gedbar)"
              aria-invalid={!!(roomErr && touched)}
              className={cn("h-11 w-full rounded-md border bg-[var(--bg-surface-solid)] pr-3 pl-10 text-sm text-strong outline-none placeholder:text-subtle focus:border-brand", roomErr && touched ? "border-mk-rose" : "border-line")}
            />
            <datalist id="room-list">
              {rooms.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </div>
          {roomErr && touched && (
            <p role="alert" className="mt-1.5 text-xs font-semibold text-mk-rose">
              {roomErr}
            </p>
          )}
        </motion.fieldset>

        <motion.fieldset variants={step}>
          <Legend>Pengingat</Legend>
          <div role="radiogroup" aria-label="Pengingat" className="mt-2 flex flex-wrap gap-1.5">
            {REMINDERS.map((r) => (
              <ReminderChip key={r} r={r} group="form" active={d.reminder === r} onClick={() => set({ reminder: r })} />
            ))}
          </div>
        </motion.fieldset>

        <motion.fieldset variants={step}>
          <Legend htmlFor="note">Catatan (opsional)</Legend>
          <div className="relative mt-2">
            <StickyNote className="pointer-events-none absolute top-3 left-3.5 size-4 text-subtle" />
            <textarea id="note" rows={2} value={d.note ?? ""} onChange={(e) => set({ note: e.target.value })} placeholder="mis. Bawa laptop, kuis di 30 menit awal" className="w-full resize-none rounded-md border border-line bg-[var(--bg-surface-solid)] py-2.5 pr-3 pl-10 text-sm text-strong outline-none placeholder:text-subtle focus:border-brand" />
          </div>
        </motion.fieldset>

        <motion.div variants={step} className="flex items-center gap-3 rounded-lg border border-line p-3.5">
          <div className="flex-1">
            <p className="text-sm font-semibold text-strong">Sinkron ke Google Calendar</p>
            <p className="text-[11px] text-subtle">{once ? "Acara sekali dibuat di kalendermu pada tanggalnya." : "Acara berulang mingguan otomatis dibuat di kalendermu."}</p>
          </div>
          <Switch on={d.synced} label="Sinkron ke Google Calendar" onChange={(v) => set({ synced: v })} />
        </motion.div>
      </motion.form>

      <div className="flex gap-2 border-t border-line p-4">
        <motion.button type="button" whileTap={{ scale: 0.96 }} onClick={onClose} className="h-11 rounded-pill border border-line px-5 text-sm font-semibold text-strong hover:bg-muted">
          Batal
        </motion.button>
        <motion.button
          type="submit"
          form="session-form"
          whileHover={{ scale: valid ? 1.02 : 1 }}
          whileTap={{ scale: 0.96 }}
          className={cn(
            "group relative flex h-11 flex-1 items-center justify-center gap-2 overflow-hidden rounded-pill bg-[linear-gradient(135deg,#1D4ED8_0%,#2563EB_45%,#38BDF8_120%)] text-sm font-semibold text-white shadow-[0_12px_28px_-12px_rgba(37,99,235,0.9)] transition-opacity",
            !valid && "opacity-60"
          )}
        >
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 animate-shine bg-gradient-to-r from-transparent via-white/40 to-transparent" />
          <Check className="size-4" /> {editing ? "Simpan perubahan" : "Simpan jadwal"}
        </motion.button>
      </div>
    </>
  )
}

const step = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } } }

function Legend({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  const cls = "text-xs font-bold tracking-wide text-subtle uppercase"
  return htmlFor ? (
    <label htmlFor={htmlFor} className={cls}>
      {children}
    </label>
  ) : (
    <legend className={cls}>{children}</legend>
  )
}

function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-0.5 rounded-md border border-line bg-[var(--bg-surface-solid)] px-3 py-2 focus-within:border-brand">
      <span className="text-[11px] font-semibold text-subtle">{label}</span>
      <input type="time" step={300} min={fmt(DAY_START)} max={fmt(DAY_END)} value={value} onChange={(e) => onChange(e.target.value)} className="num w-full min-w-0 bg-transparent text-base font-semibold text-strong outline-none [color-scheme:light] dark:[color-scheme:dark]" />
    </label>
  )
}

/** "Ulangi tiap minggu" checkbox for a kegiatan (shown under Waktu) */
function RepeatCheck({ on, onChange, day, color }: { on: boolean; onChange: (v: boolean) => void; day: string; color: string }) {
  return (
    <motion.label
      variants={step}
      className={cn("flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition-colors duration-300", on ? "border-transparent" : "border-line hover:border-brand/30")}
      style={on ? { background: `color-mix(in oklab, ${color} 10%, var(--bg-surface-solid))`, boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${color} 40%, transparent)` } : undefined}
    >
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <motion.span
        aria-hidden
        animate={{ scale: on ? [0.8, 1.12, 1] : 1 }}
        transition={{ duration: 0.3, ease: EASE }}
        className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-[6px] border-2 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-brand/50"
        style={{ borderColor: on ? color : "var(--text-subtle)", background: on ? color : "transparent" }}
      >
        <AnimatePresence>
          {on && (
            <motion.svg key="tick" viewBox="0 0 16 16" className="size-3.5 text-white" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <motion.path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.25, ease: EASE }} />
            </motion.svg>
          )}
        </AnimatePresence>
      </motion.span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-strong">
          <Repeat className="size-3.5" style={{ color }} /> Ulangi tiap minggu
        </span>
        <span className="mt-0.5 block text-[11px] text-subtle">
          {on ? `Oke, kegiatan ini bakal muncul tiap ${day} sampai semester kelar.` : "Centang kalau kegiatannya rutin, misal latihan UKM tiap minggu."}
        </span>
      </span>
    </motion.label>
  )
}
