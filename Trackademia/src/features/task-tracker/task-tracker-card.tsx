"use client"

import { useMemo, useRef, useState, type FormEvent, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, LayoutGroup, motion } from "motion/react"
import { CalendarClock, Check, FileText, ListTodo, Paperclip, Plus, Save, Trash2, UploadCloud, X } from "lucide-react"
import { useFocusTrap } from "@/hooks/use-focus-trap"
import { cn } from "@/lib/utils"
import { SpotlightCard, SUBJECTS, SubjectChip, type SubjectKey } from "@/components/shared/primitives"

/* ───────────────────────────── model ───────────────────────────── */
type Level = "Easy" | "Medium" | "Hard"
type Sub = { id: number; t: string; done: boolean }
type Task = { id: number; t: string; detail: string; s: SubjectKey; due: number; time: string; lvl: Level; subs: Sub[]; files: string[] }

let uid = 100
const sub = (t: string, done = false): Sub => ({ id: ++uid, t, done })
const INITIAL: Task[] = [
  { id: 1, t: "Tugas 3 — Integral Parsial", detail: "Kerjakan soal 1–5 dari modul, tulis langkah lengkap.", s: "kalkulus", due: 1, time: "23:59", lvl: "Medium", subs: [sub("Cari referensi", true), sub("Kerjakan soal 1–5"), sub("Revisi & cek ulang")], files: ["Modul-Integral.pdf"] },
  { id: 2, t: "ERD Sistem Perpustakaan", detail: "Rancang ERD lengkap dengan kardinalitas.", s: "basdat", due: 4, time: "23:59", lvl: "Hard", subs: [sub("Identifikasi entitas", true), sub("Gambar relasi", true), sub("Normalisasi")], files: [] },
  { id: 3, t: "Lab 08 — OOP Bank Account", detail: "", s: "ddp", due: 2, time: "16:00", lvl: "Easy", subs: [sub("Buat class Account"), sub("Uji dengan test case")], files: ["Soal-Lab08.pdf"] },
  { id: 4, t: "Latihan Limit & Turunan", detail: "", s: "kalkulus", due: 6, time: "23:59", lvl: "Easy", subs: [sub("Latihan 1–10", true), sub("Latihan 11–20", true)], files: [] },
  { id: 5, t: "Normalisasi 3NF", detail: "", s: "basdat", due: 3, time: "23:59", lvl: "Medium", subs: [sub("Baca materi"), sub("Kerjakan studi kasus"), sub("Kumpulkan")], files: [] },
]
const FILTERS = ["Semua", "Kalkulus", "Basis Data", "Deadline"] as const
const LEVELS: Level[] = ["Easy", "Medium", "Hard"]
const LEVEL_TONE: Record<Level, string> = { Easy: "text-mk-emerald", Medium: "text-mk-amber", Hard: "text-mk-rose" }

const progressOf = (subs: Sub[]) => (subs.length ? Math.round((subs.filter((s) => s.done).length / subs.length) * 100) : 0)
const statusOf = (pct: number) => (pct === 100 ? "Done" : pct === 0 ? "Not started" : "In progress")
const dueLabel = (d: number) => (d < 0 ? "Lewat" : d === 0 ? "Hari ini" : `H-${d}`)

function StatusBadge({ pct, className }: { pct: number; className?: string }) {
  const s = statusOf(pct)
  return (
    <span
      className={cn(
        "shrink-0 rounded-pill px-2 py-0.5 text-[10px] font-bold uppercase",
        s === "Done" ? "bg-mk-emerald/15 text-mk-emerald" : s === "In progress" ? "bg-mk-amber/15 text-mk-amber" : "bg-muted text-subtle",
        className
      )}
    >
      {s}
    </span>
  )
}

function ProgressBar({ pct, size = "sm" }: { pct: number; size?: "sm" | "lg" }) {
  return (
    <div className="flex items-center gap-3">
      <div className={cn("flex-1 overflow-hidden rounded-full bg-line", size === "lg" ? "h-2.5" : "h-1.5")}>
        <motion.div
          className={cn("h-full rounded-full", pct === 100 ? "bg-mk-emerald" : "bg-[linear-gradient(90deg,#2563EB,#38BDF8)]")}
          initial={false}
          animate={{ width: `${pct}%` }}
          transition={{ type: "spring", stiffness: 140, damping: 20 }}
        />
      </div>
      <motion.span key={pct} initial={{ y: -6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className={cn("num w-10 text-right font-semibold text-strong", size === "lg" ? "text-sm" : "text-xs")}>
        {pct}%
      </motion.span>
    </div>
  )
}

/** Small ring showing a task's progress (replaces the old click-to-increment checkbox). */
function ProgressRing({ pct }: { pct: number }) {
  const R = 10
  const C = 2 * Math.PI * R
  if (pct === 100)
    return (
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-mk-emerald text-white">
        <Check className="size-3.5" strokeWidth={3.5} />
      </span>
    )
  return (
    <svg viewBox="0 0 24 24" className="size-6 shrink-0 -rotate-90" aria-hidden>
      <circle cx="12" cy="12" r={R} fill="none" stroke="var(--border-glass)" strokeWidth="3" />
      <motion.circle cx="12" cy="12" r={R} fill="none" stroke="var(--brand-primary)" strokeWidth="3" strokeLinecap="round" strokeDasharray={C} initial={false} animate={{ strokeDashoffset: C * (1 - pct / 100) }} />
    </svg>
  )
}

/* ───────────────────────────── modal shell ───────────────────────────── */
function Modal({ open, onClose, labelledBy, children, wide }: { open: boolean; onClose: () => void; labelledBy: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useFocusTrap(open, ref, onClose)
  if (typeof document === "undefined") return null
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="absolute inset-0 bg-[#040711]/60 backdrop-blur-sm" />
          <motion.div
            ref={ref}
            initial={{ opacity: 0, y: 40, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 340, damping: 32 }}
            className={cn("surface relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-xl sm:rounded-xl", wide ? "sm:max-w-2xl" : "sm:max-w-md")}
          >
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  )
}

function ModalHeader({ id, title, sub: subtitle, onClose }: { id: string; title: string; sub?: ReactNode; onClose: () => void }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-line p-5">
      <div className="min-w-0">
        <h3 id={id} className="text-lg font-bold tracking-tight text-strong">
          {title}
        </h3>
        {subtitle && <div className="mt-1.5">{subtitle}</div>}
      </div>
      <motion.button whileTap={{ scale: 0.88 }} onClick={onClose} aria-label="Tutup" className="grid size-9 shrink-0 place-items-center rounded-pill border border-line text-strong hover:bg-muted">
        <X className="size-4" />
      </motion.button>
    </div>
  )
}

/* ───────────────────────────── progress popup ───────────────────────────── */
function ProgressModal({ task, onClose, onSave }: { task: Task | null; onClose: () => void; onSave: (id: number, subs: Sub[]) => void }) {
  const [draft, setDraft] = useState<Sub[]>([])
  const [forId, setForId] = useState<number | null>(null)
  // reset the draft whenever a different task opens
  if (task && forId !== task.id) {
    setForId(task.id)
    setDraft(task.subs.map((s) => ({ ...s })))
  }
  const pct = progressOf(draft)
  const changed = !!task && draft.some((d, i) => d.done !== task.subs[i]?.done)

  return (
    <Modal open={!!task} onClose={onClose} labelledBy="progress-title">
      {task && (
        <>
          <ModalHeader
            id="progress-title"
            title={task.t}
            onClose={onClose}
            sub={
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-subtle">
                <SubjectChip s={task.s} />
                <span className="num">{dueLabel(task.due)} · {task.time}</span>
                <span className={cn("font-semibold", LEVEL_TONE[task.lvl])}>· {task.lvl}</span>
              </div>
            }
          />
          <div className="space-y-5 overflow-y-auto p-5">
            {task.detail && <p className="text-sm leading-relaxed text-body">{task.detail}</p>}
            {task.files.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {task.files.map((f) => (
                  <span key={f} className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2.5 py-1.5 text-xs font-medium text-strong">
                    <FileText className="size-3.5 text-mk-rose" /> {f}
                  </span>
                ))}
              </div>
            )}
            <div>
              <p className="mb-2.5 text-[11px] font-bold tracking-wider text-subtle uppercase">Subtugas</p>
              <ul className="space-y-1.5">
                {draft.map((s) => (
                  <li key={s.id}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 transition-colors hover:bg-muted">
                      <input type="checkbox" className="peer sr-only" checked={s.done} onChange={() => setDraft((d) => d.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)))} />
                      <motion.span
                        animate={s.done ? { scale: [1, 1.2, 1] } : { scale: 1 }}
                        transition={{ duration: 0.3 }}
                        className={cn("grid size-5 shrink-0 place-items-center rounded-[6px] border-2 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-ring", s.done ? "border-brand bg-brand text-white" : "border-line")}
                      >
                        <AnimatePresence>{s.done && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}><Check className="size-3" strokeWidth={3.5} /></motion.span>}</AnimatePresence>
                      </motion.span>
                      <span className={cn("text-sm transition-colors", s.done ? "text-subtle line-through" : "text-strong")}>{s.t}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-lg border border-line bg-muted/60 p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-body">Progress setelah disimpan</span>
                <StatusBadge pct={pct} />
              </div>
              <ProgressBar pct={pct} size="lg" />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-line p-4">
            <button onClick={onClose} className="h-10 rounded-pill px-4 text-sm font-semibold text-body hover:text-strong">
              Batal
            </button>
            <motion.button
              whileHover={changed ? { scale: 1.03 } : {}}
              whileTap={changed ? { scale: 0.95 } : {}}
              disabled={!changed}
              onClick={() => onSave(task.id, draft)}
              className="flex h-10 items-center gap-2 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] px-5 text-sm font-semibold text-white shadow-[0_10px_24px_-10px_rgba(37,99,235,0.9)] disabled:opacity-40"
            >
              <Save className="size-4" /> Simpan progress
            </motion.button>
          </div>
        </>
      )}
    </Modal>
  )
}

/* ───────────────────────────── add-task form ───────────────────────────── */
const inputCls =
  "w-full rounded-md border border-line bg-[var(--bg-canvas)] px-3 py-2.5 text-sm text-strong outline-none transition-[border-color,box-shadow] placeholder:text-subtle focus:border-brand/60 focus:shadow-[0_0_0_4px_color-mix(in_oklab,var(--brand-primary)_15%,transparent)]"

function Field({ label, required, error, children, htmlFor }: { label: string; required?: boolean; error?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-xs font-bold text-strong">
        {label} {required && <span className="text-mk-rose">*</span>}
      </label>
      {children}
      <AnimatePresence>
        {error && (
          <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-1 text-[11px] font-semibold text-mk-rose">
            {error}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  )
}

const todayISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}
const daysUntil = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  const t = new Date()
  const today = Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())
  return Math.round((Date.UTC(y, m - 1, d) - today) / 86400000)
}

function AddTaskModal({ open, today, onClose, onAdd }: { open: boolean; today: string; onClose: () => void; onAdd: (t: Task) => void }) {
  const [name, setName] = useState("")
  const [detail, setDetail] = useState("")
  const [subject, setSubject] = useState<SubjectKey | null>(null)
  const [files, setFiles] = useState<string[]>([])
  const [lvl, setLvl] = useState<Level>("Medium")
  const [subs, setSubs] = useState<string[]>([])
  const [subInput, setSubInput] = useState("")
  const [date, setDate] = useState("")
  const [time, setTime] = useState("23:59")
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [drag, setDrag] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const clearErr = (k: string) =>
    setErrors((e) => {
      if (!e[k]) return e
      const n = { ...e }
      delete n[k]
      return n
    })

  const reset = () => {
    setName(""); setDetail(""); setSubject(null); setFiles([]); setLvl("Medium"); setSubs([]); setSubInput(""); setDate(""); setTime("23:59"); setErrors({})
  }
  const close = () => {
    onClose()
    setTimeout(reset, 300)
  }
  const addFiles = (list: FileList | null) => list && setFiles((f) => [...f, ...Array.from(list).map((x) => x.name)].slice(0, 5))
  const addSub = () => {
    const v = subInput.trim()
    if (!v) return
    setSubs((s) => [...s, v])
    setSubInput("")
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const err: Record<string, string> = {}
    if (!name.trim()) err.name = "Nama tugas wajib diisi."
    if (!subject) err.subject = "Pilih mata kuliah."
    if (!date) err.date = "Tentukan deadline."
    else if (daysUntil(date) < 0) err.date = "Deadline tidak boleh di masa lalu."
    setErrors(err)
    if (Object.keys(err).length) return
    const pending = subInput.trim() ? [...subs, subInput.trim()] : subs
    onAdd({
      id: Date.now(),
      t: name.trim(),
      detail: detail.trim(),
      s: subject!,
      due: daysUntil(date),
      time,
      lvl,
      subs: (pending.length ? pending : [`Selesaikan ${name.trim()}`]).map((t) => sub(t)),
      files,
    })
    close()
  }

  return (
    <Modal open={open} onClose={close} labelledBy="add-task-title" wide>
      <ModalHeader id="add-task-title" title="Tambah tugas baru" onClose={close} sub={<p className="text-xs text-subtle">Isi detailnya — progress akan dihitung dari subtugas yang kamu centang.</p>} />
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col" noValidate>
        <div className="grid gap-4 overflow-y-auto p-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="Nama tugas" required error={errors.name} htmlFor="tt-name">
              <input id="tt-name" data-autofocus value={name} onChange={(e) => {
                setName(e.target.value)
                clearErr("name")
              }} placeholder="cth. Tugas 4 — Deret Taylor" className={inputCls} maxLength={80} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Detail tugas" htmlFor="tt-detail">
              <textarea id="tt-detail" value={detail} onChange={(e) => setDetail(e.target.value)} rows={3} placeholder="Instruksi dosen, format pengumpulan, catatan…" className={cn(inputCls, "resize-none")} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Mata kuliah" required error={errors.subject}>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Mata kuliah">
                {(Object.keys(SUBJECTS) as SubjectKey[]).map((k) => {
                  const s = SUBJECTS[k]
                  const on = subject === k
                  return (
                    <motion.button
                      type="button"
                      key={k}
                      role="radio"
                      aria-checked={on}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => {
                        setSubject(k)
                        clearErr("subject")
                      }}
                      className={cn("flex items-center gap-2 rounded-md border px-2.5 py-2 text-left text-xs font-semibold transition-colors", on ? "text-strong" : "border-line text-body hover:text-strong")}
                      style={on ? { borderColor: s.color, background: `color-mix(in oklab, ${s.color} 12%, transparent)` } : undefined}
                    >
                      <span className="size-2 shrink-0 rounded-full" style={{ background: s.color }} />
                      <span className="truncate">{s.name}</span>
                    </motion.button>
                  )
                })}
              </div>
            </Field>
          </div>
          <Field label="Tingkat kesulitan">
            <div className="flex rounded-pill bg-muted p-1" role="radiogroup" aria-label="Tingkat kesulitan">
              {LEVELS.map((l) => (
                <button type="button" key={l} role="radio" aria-checked={lvl === l} onClick={() => setLvl(l)} className={cn("relative flex-1 rounded-pill py-1.5 text-xs font-semibold transition-colors", lvl === l ? "text-white" : "text-body hover:text-strong")}>
                  {lvl === l && <motion.span layoutId="tt-level" className="absolute inset-0 rounded-pill bg-brand" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
                  <span className="relative">{l}</span>
                </button>
              ))}
            </div>
          </Field>
          <Field label="Deadline" required error={errors.date} htmlFor="tt-date">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <CalendarClock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" />
                <input id="tt-date" type="date" min={today} value={date} onChange={(e) => {
                    setDate(e.target.value)
                    clearErr("date")
                  }} className={cn(inputCls, "num pl-9")} />
              </div>
              <input type="time" aria-label="Jam deadline" value={time} onChange={(e) => setTime(e.target.value)} className={cn(inputCls, "num w-36 shrink-0")} />
            </div>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Subtugas">
              <div className="flex gap-2">
                <input
                  value={subInput}
                  onChange={(e) => setSubInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      addSub()
                    }
                  }}
                  placeholder="cth. Cari referensi — tekan Enter"
                  className={inputCls}
                  aria-label="Nama subtugas"
                />
                <motion.button type="button" whileTap={{ scale: 0.92 }} onClick={addSub} className="flex shrink-0 items-center gap-1 rounded-md border border-line px-3 text-xs font-semibold text-strong hover:bg-brand-soft">
                  <Plus className="size-4" /> Tambah
                </motion.button>
              </div>
              <ul className="mt-2 space-y-1.5">
                <AnimatePresence initial={false}>
                  {subs.map((s, i) => (
                    <motion.li key={s + i} layout initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 20 }} className="flex items-center gap-2.5 rounded-md bg-muted px-3 py-2 text-sm text-strong">
                      <span className="size-4 shrink-0 rounded-[5px] border-2 border-line" />
                      <span className="flex-1 truncate">{s}</span>
                      <button type="button" onClick={() => setSubs((x) => x.filter((_, j) => j !== i))} aria-label={`Hapus subtugas ${s}`} className="text-subtle hover:text-mk-rose">
                        <Trash2 className="size-4" />
                      </button>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
              {!subs.length && <p className="mt-1.5 text-[11px] text-subtle">Kosong? Trackademia membuat satu subtugas otomatis.</p>}
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Lampiran file">
              <div
                onDragOver={(e) => {
                  e.preventDefault()
                  setDrag(true)
                }}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDrag(false)
                  addFiles(e.dataTransfer.files)
                }}
                className={cn("flex items-center gap-3 rounded-md border-2 border-dashed px-4 py-3 transition-colors", drag ? "border-glow bg-brand-soft" : "border-line")}
              >
                <UploadCloud className="size-5 shrink-0 text-brand dark:text-glow" />
                <p className="flex-1 text-xs text-body">Tarik file ke sini atau</p>
                <button type="button" onClick={() => fileRef.current?.click()} className="rounded-pill border border-line px-3 py-1.5 text-xs font-semibold text-strong hover:bg-brand-soft">
                  Pilih file
                </button>
                <input ref={fileRef} type="file" multiple hidden onChange={(e) => addFiles(e.target.files)} />
              </div>
              {files.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {files.map((f, i) => (
                    <span key={f + i} className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2.5 py-1.5 text-xs font-medium text-strong">
                      <Paperclip className="size-3.5 text-subtle" /> <span className="max-w-[12rem] truncate">{f}</span>
                      <button type="button" onClick={() => setFiles((x) => x.filter((_, j) => j !== i))} aria-label={`Hapus ${f}`} className="text-subtle hover:text-mk-rose">
                        <X className="size-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </Field>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-line p-4">
          <button type="button" onClick={close} className="h-10 rounded-pill px-4 text-sm font-semibold text-body hover:text-strong">
            Batal
          </button>
          <motion.button type="submit" whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.95 }} className="flex h-10 items-center gap-2 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] px-5 text-sm font-semibold text-white shadow-[0_10px_24px_-10px_rgba(37,99,235,0.9)]">
            <Plus className="size-4" /> Simpan tugas
          </motion.button>
        </div>
      </form>
    </Modal>
  )
}

/* ───────────────────────────── card ───────────────────────────── */
export function TaskTrackerCard({ head }: { head: (p: { icon: typeof ListTodo; kicker: string; title: string; desc: string }) => ReactNode }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("Semua")
  const [tasks, setTasks] = useState(INITIAL)
  const [openId, setOpenId] = useState<number | null>(null)
  const [adding, setAdding] = useState(false)
  const [today, setToday] = useState("")
  const [flash, setFlash] = useState<number | null>(null)

  const visible = useMemo(() => {
    let list = [...tasks]
    if (filter === "Kalkulus") list = list.filter((t) => t.s === "kalkulus")
    if (filter === "Basis Data") list = list.filter((t) => t.s === "basdat")
    if (filter === "Deadline") list.sort((a, b) => a.due - b.due)
    return list
  }, [filter, tasks])

  const pulse = (id: number) => {
    setFlash(id)
    setTimeout(() => setFlash((f) => (f === id ? null : f)), 1600)
  }

  return (
    <SpotlightCard className="flex h-full flex-col p-6 sm:p-8">
      {head({
        icon: ListTodo,
        kicker: "Task Tracker",
        title: "Catat, pecah jadi subtugas, simpan progress.",
        desc: "Tambah tugas lengkap dengan detail, matkul, lampiran, tingkat kesulitan, subtugas, dan deadline. Klik tugas untuk mencentang subtugas lalu simpan progress-nya.",
      })}
      <div className="relative z-10 mt-6 flex flex-wrap items-center gap-1.5">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter tugas">
          {FILTERS.map((f) => (
            <motion.button key={f} role="tab" aria-selected={filter === f} whileTap={{ scale: 0.94 }} onClick={() => setFilter(f)} className={cn("relative rounded-pill px-3.5 py-1.5 text-xs font-semibold transition-colors", filter === f ? "text-white" : "bg-muted text-body hover:text-strong")}>
              {filter === f && <motion.span layoutId="bento-filter" className="absolute inset-0 rounded-pill bg-brand" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
              <span className="relative">{f}</span>
            </motion.button>
          ))}
        </div>
        <motion.button
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => {
            setToday(todayISO()) // read the clock on click, never during prerender
            setAdding(true)
          }}
          className="ml-auto flex items-center gap-1.5 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] px-3.5 py-1.5 text-xs font-semibold text-white shadow-[0_8px_20px_-8px_rgba(37,99,235,0.9)]"
        >
          <Plus className="size-3.5" /> Tambah tugas
        </motion.button>
      </div>
      <LayoutGroup>
        <motion.ul layout className="relative z-10 mt-4 max-h-[392px] flex-1 space-y-2 overflow-y-auto pr-1 [scrollbar-width:thin]">
          <AnimatePresence mode="popLayout" initial={false}>
            {visible.map((t) => {
              const pct = progressOf(t.subs)
              return (
                <motion.li key={t.id} layout initial={{ opacity: 0, scale: 0.96, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.15 } }} transition={{ type: "spring", stiffness: 380, damping: 32 }}>
                  <motion.button
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.985 }}
                    onClick={() => setOpenId(t.id)}
                    aria-label={`Buka subtugas ${t.t}`}
                    className={cn("relative block w-full overflow-hidden rounded-lg border bg-[var(--bg-surface-solid)] p-3.5 text-left transition-colors hover:border-brand/40", flash === t.id ? "border-brand/60" : "border-line")}
                  >
                    {flash === t.id && <motion.span aria-hidden initial={{ opacity: 0.9 }} animate={{ opacity: 0 }} transition={{ duration: 1.5 }} className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,color-mix(in_oklab,var(--brand-glow)_28%,transparent),transparent)]" />}
                    <div className="relative flex items-center gap-3">
                      <ProgressRing pct={pct} />
                      <div className="min-w-0 flex-1">
                        <p className={cn("truncate text-sm font-semibold", pct === 100 ? "text-subtle line-through" : "text-strong")}>{t.t}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <SubjectChip s={t.s} />
                          <span className="num text-[11px] text-subtle">{dueLabel(t.due)}</span>
                          <span className={cn("text-[11px] font-medium", LEVEL_TONE[t.lvl])}>· {t.lvl}</span>
                          {t.files.length > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[11px] text-subtle">
                              <Paperclip className="size-3" /> {t.files.length}
                            </span>
                          )}
                          <span className="num text-[11px] text-subtle">· {t.subs.filter((s) => s.done).length}/{t.subs.length} subtugas</span>
                        </div>
                      </div>
                      <StatusBadge pct={pct} className="hidden sm:inline" />
                    </div>
                    <div className="relative mt-3">
                      <ProgressBar pct={pct} />
                    </div>
                  </motion.button>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </motion.ul>
      </LayoutGroup>
      <p className="relative z-10 mt-4 text-xs text-subtle">↑ Klik tugas untuk update subtugas, atau tambah tugas baru.</p>

      <ProgressModal
        task={tasks.find((t) => t.id === openId) ?? null}
        onClose={() => setOpenId(null)}
        onSave={(id, subs) => {
          setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, subs } : t)))
          setOpenId(null)
          pulse(id)
        }}
      />
      <AddTaskModal
        open={adding}
        today={today}
        onClose={() => setAdding(false)}
        onAdd={(task) => {
          setTasks((ts) => [task, ...ts])
          setFilter("Semua")
          pulse(task.id)
        }}
      />
    </SpotlightCard>
  )
}

