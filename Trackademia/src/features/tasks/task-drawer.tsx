"use client"

import { TaskFocusHistory } from "@/features/focus-timer/analytics"

import { useRef, useState, type DragEvent, type ReactNode } from "react"
import { AnimatePresence, motion } from "motion/react"
import { BellRing, BookPlus, Check, CheckCheck, FolderOpen, Paperclip, Pencil, Plus, Trash2, UploadCloud, X } from "lucide-react"
import { AddLabelPanel } from "@/components/shared/add-label-panel"
import { nextTone, useCourses } from "@/components/shared/courses"
import { useToast } from "@/components/shared/toast"
import { EASE } from "@/components/shared/primitives"
import { useFocusTrap } from "@/hooks/use-focus-trap"
import { cn } from "@/lib/utils"
import { LEVELS, LEVEL_TONE, MAX_DESCRIPTION, fmtDeadline, offsetLabel, progress, statusOf, timeLeft, type ReminderCfg, type Task } from "./data"

type Props = {
  task: Task | null
  now: number
  cfg: ReminderCfg
  onClose: () => void
  onSave: (t: Task) => Promise<Task | null>
  onDelete: (t: Task) => void
  onAttach: (t: Task, files: File[]) => Promise<Task | null>
  onDetach: (t: Task, fileId: string) => Promise<Task | null>
  onReminders: () => void
}

/** Slide-over: read-only detail first (tick sub-tugas langsung), then "Ubah detail" for the full form. */
export function TaskDrawer(props: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useFocusTrap(!!props.task, ref, props.onClose)
  return (
    <AnimatePresence>
      {props.task && (
        <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-labelledby="task-title">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={props.onClose} className="absolute inset-0 bg-[#040711]/55 backdrop-blur-sm" />
          <motion.div
            ref={ref}
            initial={{ x: "100%", opacity: 0.6 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "100%", opacity: 0.6 }}
            transition={{ type: "spring", stiffness: 300, damping: 34 }}
            className="surface absolute inset-y-0 right-0 flex w-full max-w-lg flex-col overflow-hidden sm:inset-y-3 sm:right-3 sm:rounded-xl"
          >
            <Body key={props.task.id || "new"} {...props} task={props.task} />
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}

function Body({ task, now, cfg, onClose, onSave, onDelete, onAttach, onDetach, onReminders }: Props & { task: Task }) {
  const isNew = !task.id
  const { courses, courseOf, addCourse } = useCourses()
  const toast = useToast()
  const [addingCourse, setAddingCourse] = useState(false)
  const [mode, setMode] = useState<"view" | "edit">(isNew ? "edit" : "view")
  const [d, setD] = useState<Task>(() => ({
    ...task,
    subject: task.subject ?? (isNew ? (courses[0]?.key ?? null) : null),
  }))
  const [busy, setBusy] = useState(false)
  const [titleErr, setTitleErr] = useState(false)
  const [newSub, setNewSub] = useState("")
  const [confirmDel, setConfirmDel] = useState(false)
  const [drag, setDrag] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const set = (p: Partial<Task>) => setD((x) => ({ ...x, ...p }))
  const p = progress(d)
  const left = timeLeft(d.deadline, now)
  const course = d.subject ? courseOf(d.subject) : null
  const remText = d.reminder ? `${cfg.offsets.map(offsetLabel).join(", ") || "Tidak ada jadwal"} sebelum deadline` : "Tidak ada pengingat untuk tugas ini"

  const save = async (next: Task = d) => {
    if (!next.title.trim()) {
      setTitleErr(true)
      setMode("edit")
      return
    }
    setBusy(true)
    const saved = await onSave({ ...next, title: next.title.trim(), description: next.description?.trim() ?? "" })
    setBusy(false)
    if (saved) {
      setD(saved)
      if (isNew) onClose()
      else setMode("view")
    }
  }
  /** view mode: ticking a sub-tugas saves right away (progress = checklist) */
  const toggle = (i: number) => {
    const next = {
      ...d,
      subtasks: d.subtasks.map((s, j) => (j === i ? { ...s, done: !s.done } : s)),
    }
    setD(next)
    if (mode === "view") void save(next)
  }
  /** "Tandai selesai" — a tugas without sub-tugas is done when the student says so */
  const toggleDone = () => {
    const next = { ...d, doneAt: d.doneAt != null ? null : Date.now() }
    setD(next)
    if (mode === "view") void save(next)
  }
  /** with sub-tugas: tick them all at once */
  const finishAll = () => {
    const next = { ...d, subtasks: d.subtasks.map((s) => ({ ...s, done: true })) }
    setD(next)
    if (mode === "view") void save(next)
  }
  const addSub = () => {
    const v = newSub.trim()
    if (!v) return
    set({ subtasks: [...d.subtasks, { title: v, done: false }] })
    setNewSub("")
  }
  const upload = async (list: FileList | null) => {
    if (!list?.length) return
    setBusy(true)
    const saved = await onAttach(d, Array.from(list))
    setBusy(false)
    if (saved) setD((x) => ({ ...x, attachments: saved.attachments }))
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDrag(false)
    void upload(e.dataTransfer.files)
  }
  const localDate = new Date(d.deadline - new Date(d.deadline).getTimezoneOffset() * 6e4).toISOString().slice(0, 16)

  return (
    <>
      <div className="relative isolate overflow-hidden border-b border-line p-5">
        {course && (
          <div
            aria-hidden
            className="absolute inset-0 -z-10"
            style={{
              background: `linear-gradient(135deg, color-mix(in oklab, ${course.color} 22%, var(--bg-surface-solid)), var(--bg-surface-solid) 70%)`,
            }}
          />
        )}
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs font-bold tracking-wide text-subtle uppercase">{isNew ? "Tugas baru" : mode === "edit" ? "Ubah detail tugas" : "Detail tugas"}</p>
          <motion.button
            whileTap={{ scale: 0.88 }}
            onClick={onClose}
            aria-label="Tutup"
            className="grid size-9 shrink-0 place-items-center rounded-pill border border-line bg-[var(--bg-surface-solid)] text-strong hover:bg-muted"
          >
            <X className="size-4" />
          </motion.button>
        </div>
        {mode === "view" && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE }} className="mt-2">
            {course && (
              <span
                className="inline-flex items-center gap-1.5 text-xs font-semibold"
                style={{
                  color: `color-mix(in oklab, ${course.color} 75%, var(--text-strong))`,
                }}
              >
                <span className="size-1.5 rounded-full" style={{ background: course.color }} /> {course.name}
              </span>
            )}
            <h2 id="task-title" className="mt-1 text-2xl leading-tight font-extrabold tracking-[-0.03em] text-strong">
              {d.title}
            </h2>
            {d.description && <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-body">{d.description}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <LevelChip level={d.level} />
              <span className={cn("num text-xs font-semibold", left.late && p < 100 ? "text-mk-rose" : "text-body")}>
                {fmtDeadline(d.deadline)} · {p === 100 ? "Selesai" : left.label}
              </span>
            </div>
          </motion.div>
        )}
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-5">
        {!isNew && <TaskFocusHistory taskId={d.id} />}
        {mode === "edit" && (
          <>
            <Field label="Judul tugas">
              <input
                value={d.title}
                autoFocus={isNew}
                onChange={(e) => {
                  set({ title: e.target.value })
                  setTitleErr(false)
                }}
                placeholder="mis. Revisi laporan praktikum"
                aria-invalid={titleErr}
                className={cn(
                  "h-11 w-full rounded-md border bg-[var(--bg-surface-solid)] px-3 text-sm text-strong outline-none placeholder:text-subtle focus:border-brand",
                  titleErr ? "border-mk-rose" : "border-line"
                )}
              />
              {titleErr && (
                <p role="alert" className="mt-1 text-xs font-semibold text-mk-rose">
                  Judul tugas wajib diisi.
                </p>
              )}
            </Field>
            <Field label="Deskripsi" hint="opsional">
              <textarea
                value={d.description ?? ""}
                onChange={(e) => set({ description: e.target.value.slice(0, MAX_DESCRIPTION) })}
                rows={3}
                placeholder="mis. Kerjakan bab 2, pakai template dari dosen, kumpul lewat EMAS."
                className="field-sizing-content max-h-60 min-h-[84px] w-full resize-y rounded-md border border-line bg-[var(--bg-surface-solid)] px-3 py-2.5 text-sm leading-relaxed text-strong outline-none placeholder:text-subtle focus:border-brand"
              />
              {(d.description?.length ?? 0) > MAX_DESCRIPTION - 200 && (
                <p className="num mt-1 text-right text-[11px] text-subtle">
                  {d.description?.length}/{MAX_DESCRIPTION}
                </p>
              )}
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Mata kuliah">
                <select
                  value={d.subject ?? ""}
                  onChange={(e) => set({ subject: e.target.value || null })}
                  className="h-11 w-full rounded-md border border-line bg-[var(--bg-surface-solid)] px-3 text-sm text-strong outline-none focus:border-brand"
                >
                  <option value="">Tanpa mata kuliah</option>
                  {course?.unknown && <option value={d.subject ?? ""}>{course.name}</option>}
                  {courses.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {!addingCourse && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setAddingCourse(true)}
                    className="mt-1.5 flex items-center gap-1 rounded-md border border-dashed border-brand/40 px-2.5 py-1.5 text-xs font-semibold text-brand transition-colors hover:border-brand hover:bg-brand-soft dark:border-glow/40 dark:text-glow"
                  >
                    <Plus className="size-3.5" /> Matkul baru
                  </motion.button>
                )}
              </Field>
              <Field label="Deadline">
                <input
                  type="datetime-local"
                  value={localDate}
                  onChange={(e) => e.target.value && set({ deadline: new Date(e.target.value).getTime() })}
                  className="num h-11 w-full rounded-md border border-line bg-[var(--bg-surface-solid)] px-3 text-sm text-strong outline-none [color-scheme:light] focus:border-brand dark:[color-scheme:dark]"
                />
              </Field>
            </div>
            <AnimatePresence initial={false}>
              {addingCourse && (
                <AddLabelPanel
                  key="add-course"
                  icon={BookPlus}
                  title="Tambah mata kuliah"
                  hint="Langsung muncul juga di Jadwal Kuliah & My File."
                  placeholder="mis. Sistem Operasi"
                  defaultTone={nextTone(courses.map((c) => c.color))}
                  onCancel={() => setAddingCourse(false)}
                  onSubmit={(name, tone) => {
                    const r = addCourse({ name, tone })
                    if (r.ok) {
                      set({ subject: r.value })
                      setAddingCourse(false)
                      toast({ tone: "success", title: "Mata kuliah ditambahkan", desc: `“${name.trim()}” dipilih untuk tugas ini.` })
                    }
                    return r
                  }}
                />
              )}
            </AnimatePresence>
            <Field label="Tingkat kesulitan">
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
                {LEVELS.map((l, i) => (
                  <button
                    type="button"
                    key={l}
                    onClick={() => set({ level: i as Task["level"] })}
                    aria-pressed={d.level === i}
                    className={cn("relative h-9 rounded-md text-xs font-semibold transition-colors", d.level === i ? "text-strong" : "text-body hover:text-strong")}
                  >
                    {d.level === i && (
                      <motion.span
                        layoutId="level-pill"
                        className="absolute inset-0 rounded-md bg-[var(--bg-surface-solid)] shadow-[var(--shadow-glass)]"
                        transition={{
                          type: "spring",
                          stiffness: 420,
                          damping: 34,
                        }}
                      />
                    )}
                    <span className="relative flex items-center justify-center gap-1.5">
                      <span className="size-1.5 rounded-full" style={{ background: `var(--mk-${LEVEL_TONE[i]})` }} /> {l}
                    </span>
                  </button>
                ))}
              </div>
            </Field>
          </>
        )}

        <Section icon={BellRing} title="Pengingat">
          <div className="flex items-center gap-3 rounded-lg border border-line p-3.5">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-strong">{d.reminder ? "Aktif" : "Nonaktif"}</p>
              <p className="text-[11px] text-subtle">{remText}</p>
            </div>
            <button type="button" onClick={onReminders} className="text-xs font-semibold text-brand hover:underline dark:text-glow">
              Atur
            </button>
            {mode === "edit" && <Switch on={d.reminder} onChange={(v) => set({ reminder: v })} label="Aktifkan pengingat" />}
          </div>
        </Section>

        <Section title={`Sub-tugas (${d.subtasks.filter((s) => s.done).length}/${d.subtasks.length})`}>
          <div className="mb-3 flex items-center gap-3">
            <span className="num text-2xl font-bold text-strong">{p}%</span>
            <div className="flex-1">
              <ProgressBar value={p} />
              <p className="mt-1 text-[11px] text-subtle">{statusOf(d)}</p>
            </div>
          </div>
          <ul className="space-y-1.5">
            <AnimatePresence initial={false}>
              {d.subtasks.map((s, i) => (
                <motion.li
                  key={`${i}-${s.title}`}
                  layout
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 12 }}
                  onClick={mode === "view" && !busy ? () => toggle(i) : undefined}
                  className={cn(
                    "group flex items-center gap-2.5 rounded-md border border-line px-3 py-2",
                    mode === "view" && "cursor-pointer transition-colors hover:border-brand/40 hover:bg-brand-soft/40"
                  )}
                >
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={s.done}
                    onClick={(e) => {
                      e.stopPropagation()
                      toggle(i)
                    }}
                    disabled={busy && mode === "view"}
                    className={cn(
                      "grid size-5 shrink-0 place-items-center rounded-[6px] border transition-colors",
                      s.done ? "border-mk-emerald bg-mk-emerald text-white" : "border-subtle/60 hover:border-brand"
                    )}
                  >
                    {s.done && <Check className="size-3.5" strokeWidth={3} />}
                  </button>
                  <span className={cn("min-w-0 flex-1 text-sm", s.done ? "text-subtle line-through" : "text-strong")}>{s.title}</span>
                  {mode === "edit" && (
                    <button
                      type="button"
                      onClick={() => set({ subtasks: d.subtasks.filter((_, j) => j !== i) })}
                      aria-label={`Hapus sub-tugas ${s.title}`}
                      className="grid size-6 place-items-center rounded-pill text-subtle hover:bg-mk-rose/12 hover:text-mk-rose"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {!d.subtasks.length && (
            <>
              <motion.button
                type="button"
                role="checkbox"
                aria-checked={d.doneAt != null}
                whileTap={{ scale: 0.98 }}
                onClick={toggleDone}
                disabled={busy && mode === "view"}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg border p-3.5 text-left transition-colors",
                  d.doneAt != null ? "border-mk-emerald/50 bg-mk-emerald/10" : "border-line hover:border-brand/40 hover:bg-brand-soft/40"
                )}
              >
                <span className={cn("grid size-7 shrink-0 place-items-center rounded-pill border-2 transition-colors", d.doneAt != null ? "border-mk-emerald bg-mk-emerald text-white" : "border-subtle/60")}>
                  <AnimatePresence>
                    {d.doneAt != null && (
                      <motion.span initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 500, damping: 22 }}>
                        <Check className="size-4" strokeWidth={3} />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-strong">{d.doneAt != null ? "Tugas selesai" : "Tandai selesai"}</span>
                  <span className="block text-[11px] text-subtle">{d.doneAt != null ? "Klik lagi kalau ternyata belum selesai." : "Tugas ini tidak punya sub-tugas — tandai langsung kalau sudah beres."}</span>
                </span>
              </motion.button>
              {mode === "edit" && <p className="mt-2 text-xs text-subtle">Atau pecah tugasmu jadi langkah kecil di bawah ini.</p>}
            </>
          )}
          {mode === "view" && d.subtasks.length > 0 && p < 100 && (
            <button type="button" onClick={finishAll} disabled={busy} className="mt-2 inline-flex items-center gap-1.5 rounded-pill px-2 py-1 text-xs font-semibold text-brand hover:bg-brand-soft disabled:opacity-50 dark:text-glow">
              <CheckCheck className="size-3.5" /> Tandai semua selesai
            </button>
          )}
          {mode === "edit" && (
            <div className="mt-2 flex gap-2">
              <input
                value={newSub}
                onChange={(e) => setNewSub(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addSub())}
                placeholder="mis. Cari referensi"
                aria-label="Sub-tugas baru"
                className="h-10 min-w-0 flex-1 rounded-md border border-line bg-[var(--bg-surface-solid)] px-3 text-sm text-strong outline-none placeholder:text-subtle focus:border-brand"
              />
              <button type="button" onClick={addSub} className="flex h-10 items-center gap-1 rounded-pill border border-line px-3.5 text-xs font-semibold text-strong hover:bg-brand-soft">
                <Plus className="size-3.5" /> Tambah
              </button>
            </div>
          )}
        </Section>

        <Section icon={Paperclip} title="Lampiran">
          {d.attachments.length > 0 && (
            <ul className="mb-2 space-y-1.5">
              {d.attachments.map((a) => (
                <li key={a.id} className="flex items-center gap-2.5 rounded-md border border-line px-3 py-2 text-sm">
                  <span className="num rounded-[5px] bg-brand-soft px-1.5 py-0.5 text-[10px] font-bold text-brand uppercase dark:text-glow">{a.ext}</span>
                  <span className="min-w-0 flex-1 truncate text-strong">{a.name.replace(/-/g, " ")}</span>
                  <span className="num text-[11px] text-subtle">{a.sizeKb} KB</span>
                  <button
                    type="button"
                    onClick={async () => {
                      setBusy(true)
                      const s = await onDetach(d, a.id)
                      setBusy(false)
                      if (s) setD((x) => ({ ...x, attachments: s.attachments }))
                    }}
                    aria-label={`Hapus lampiran ${a.name}`}
                    className="grid size-6 place-items-center rounded-pill text-subtle hover:bg-mk-rose/12 hover:text-mk-rose"
                  >
                    <X className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {isNew ? (
            <p className="text-xs text-subtle">Simpan tugas dulu, lalu tambahkan lampiran.</p>
          ) : !d.subject || course?.unknown ? (
            <p className="text-xs text-subtle">Pilih mata kuliah dulu supaya lampiran masuk ke folder My File yang tepat.</p>
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDrag(true)
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={onDrop}
              className={cn("rounded-lg border-2 border-dashed p-4 text-center text-xs transition-colors", drag ? "border-glow bg-brand-soft" : "border-line")}
            >
              <UploadCloud className="mx-auto size-5 text-brand dark:text-glow" />
              <p className="mt-1 text-body">
                Tarik file ke sini atau{" "}
                <button type="button" onClick={() => fileRef.current?.click()} className="font-semibold text-brand hover:underline dark:text-glow">
                  pilih dari perangkat
                </button>
              </p>
              <p className="mt-1 flex items-center justify-center gap-1 text-[11px] text-subtle">
                <FolderOpen className="size-3" /> Otomatis tersimpan di My File · {course?.name}
              </p>
              <input ref={fileRef} type="file" multiple hidden accept=".pdf,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg,.md,.txt,.xls,.xlsx" onChange={(e) => void upload(e.target.files)} />
            </div>
          )}
        </Section>
      </div>

      <div className="flex gap-2 border-t border-line p-4">
        {mode === "view" ? (
          <>
            <motion.button
              whileTap={{ scale: 0.96 }}
              onClick={() => setMode("edit")}
              className="flex h-11 flex-1 items-center justify-center gap-2 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] text-sm font-semibold text-white shadow-[0_12px_28px_-12px_rgba(37,99,235,0.9)]"
            >
              <Pencil className="size-4" /> Ubah detail
            </motion.button>
            <motion.button
              layout
              whileTap={{ scale: 0.96 }}
              onClick={() => (confirmDel ? onDelete(d) : setConfirmDel(true))}
              onBlur={() => setConfirmDel(false)}
              aria-label={confirmDel ? "Konfirmasi hapus tugas" : "Hapus tugas"}
              className={cn(
                "flex h-11 items-center justify-center gap-2 rounded-pill border px-4 text-sm font-semibold transition-colors",
                confirmDel ? "border-mk-rose bg-mk-rose text-white" : "border-line text-mk-rose hover:bg-mk-rose/10"
              )}
            >
              <Trash2 className="size-4" />
              {confirmDel && <span className="whitespace-nowrap">Yakin hapus?</span>}
            </motion.button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => (isNew ? onClose() : (setD(task), setMode("view")))}
              className="h-11 rounded-pill border border-line px-5 text-sm font-semibold text-strong hover:bg-muted"
            >
              Batal
            </button>
            <motion.button
              whileTap={{ scale: 0.96 }}
              disabled={busy}
              onClick={() => void save()}
              className="group relative flex h-11 flex-1 items-center justify-center gap-2 overflow-hidden rounded-pill bg-[linear-gradient(135deg,#1D4ED8_0%,#2563EB_45%,#38BDF8_120%)] text-sm font-semibold text-white shadow-[0_12px_28px_-12px_rgba(37,99,235,0.9)] disabled:opacity-60"
            >
              <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 animate-shine bg-gradient-to-r from-transparent via-white/40 to-transparent" />
              <Check className="size-4" /> {isNew ? "Simpan tugas" : "Simpan perubahan"}
            </motion.button>
          </>
        )}
      </div>
    </>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-bold tracking-wide text-subtle uppercase">
        {label}
        {hint && <span className="ml-1.5 font-semibold tracking-normal normal-case opacity-75">· {hint}</span>}
      </span>
      {children}
    </label>
  )
}

function Section({ icon: Icon, title, children }: { icon?: typeof BellRing; title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 flex items-center gap-2 text-xs font-bold tracking-wide text-subtle uppercase">
        {Icon && <Icon className="size-3.5" />} {title}
      </h3>
      {children}
    </section>
  )
}

export function LevelChip({ level, className }: { level: number; className?: string }) {
  const tone = LEVEL_TONE[level] ?? "amber"
  return (
    <span
      className={cn("rounded-pill px-2 py-0.5 text-[10px] font-bold", className)}
      style={{
        color: `color-mix(in oklab, var(--mk-${tone}) 75%, var(--text-strong))`,
        background: `color-mix(in oklab, var(--mk-${tone}) 14%, transparent)`,
      }}
    >
      {LEVELS[level]}
    </span>
  )
}

export function ProgressBar({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn("h-1.5 overflow-hidden rounded-full bg-line", className)} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <motion.div
        className={cn("h-full rounded-full", value === 100 ? "bg-mk-emerald" : "bg-[linear-gradient(90deg,#2563EB,#38BDF8)]")}
        initial={{ width: 0 }}
        animate={{ width: `${value}%` }}
        transition={{ duration: 0.7, ease: EASE }}
      />
    </div>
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
      <motion.span
        layout
        transition={{ type: "spring", stiffness: 600, damping: 32 }}
        className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow-[0_2px_6px_rgba(4,7,17,0.3)]", on ? "right-0.5" : "left-0.5")}
      />
    </button>
  )
}
