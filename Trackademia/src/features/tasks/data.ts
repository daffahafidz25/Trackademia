/** Tugas — types, helpers, and offline demo data (Ilmu Komputer matkul). */

export const LEVELS = ["Mudah", "Sedang", "Sulit"] as const
export const LEVEL_TONE = ["emerald", "amber", "rose"] as const

export type Subtask = { id?: number; title: string; done: boolean }
export type Attachment = {
  id: string
  name: string
  ext: string
  sizeKb: number
}
export type Task = {
  id: string
  title: string
  /** catatan bebas (opsional); baris baru dipertahankan */
  description?: string
  /** course key (shared catalog) or null */
  subject: string | null
  level: 0 | 1 | 2
  /** epoch ms */
  deadline: number
  reminder: boolean
  subtasks: Subtask[]
  attachments: Attachment[]
  doneAt: number | null
  /** next reminder moment (epoch ms), computed by the backend from the reminder settings; null/absent = none */
  nextReminder?: number | null
}

export type ApiTask = Omit<Task, "deadline" | "doneAt" | "nextReminder"> & {
  deadline: string
  doneAt: string | null
  nextReminder: string | null
  progress: number
}
export const fromApi = (t: ApiTask): Task => ({
  ...t,
  level: t.level as Task["level"],
  deadline: new Date(t.deadline).getTime(),
  doneAt: t.doneAt ? new Date(t.doneAt).getTime() : null,
  nextReminder: t.nextReminder ? new Date(t.nextReminder).getTime() : null,
})
export const MAX_DESCRIPTION = 2000
export const toApi = (t: Task) => ({
  title: t.title,
  description: t.description?.trim() ?? "",
  subject: t.subject,
  level: t.level,
  deadline: new Date(t.deadline).toISOString(),
  reminder: t.reminder,
  subtasks: t.subtasks.map(({ title, done }) => ({ title, done })),
  // only used when there are no sub-tugas ("Tandai selesai")
  done: t.doneAt != null,
})

/** checklist share; a tugas without sub-tugas is 100 once marked done ("Tandai selesai"), else 0 */
export const progress = (t: Pick<Task, "subtasks" | "doneAt">) =>
  t.subtasks.length ? Math.round((t.subtasks.filter((s) => s.done).length / t.subtasks.length) * 100) : t.doneAt != null ? 100 : 0
export const statusOf = (t: Pick<Task, "subtasks" | "doneAt">) => {
  const p = progress(t)
  return p === 100 ? "Selesai" : p === 0 ? "Belum mulai" : "Sedang dikerjakan"
}
export const isDone = (t: Task) => progress(t) === 100
export const isLate = (t: Task, now: number) => !isDone(t) && t.deadline < now

const MON = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"]
export const fmtDeadline = (ms: number) => {
  const d = new Date(ms)
  return `${d.getDate()} ${MON[d.getMonth()]}, ${String(d.getHours()).padStart(2, "0")}.${String(d.getMinutes()).padStart(2, "0")}`
}
/** "Sisa 3 jam" / "Sisa 2 hari" / "Terlambat 1 hari" */
export function timeLeft(ms: number, now: number): { label: string; late: boolean } {
  if (ms < now) {
    const lh = Math.floor((now - ms) / 36e5)
    return { label: lh < 24 ? `Terlambat ${Math.max(1, lh)} jam` : `Terlambat ${Math.floor(lh / 24)} hari`, late: true }
  }
  const h = Math.round((ms - now) / 36e5)
  if (h < 24) return { label: `Sisa ${Math.max(1, h)} jam`, late: false }
  return { label: `Sisa ${Math.round(h / 24)} hari`, late: false }
}
export const offsetLabel = (h: number) => (h >= 24 && h % 24 === 0 ? `H-${h / 24}` : `${h} jam`)

/* ───────────── reminders & notifications ───────────── */
export type ReminderCfg = {
  offsets: number[]
  dailyTime: string
  inApp: boolean
  browser: boolean
}
export const DEFAULT_REMINDERS: ReminderCfg = {
  offsets: [72, 24, 6],
  dailyTime: "07:00",
  inApp: true,
  browser: false,
}
// the next reminder per task is computed by the backend (TaskOut.nextReminder, app/routers/tasks.py)

export type NotifKind = "reminder" | "late" | "done" | "added" | "attach" | "timer"
export type Notif = {
  id: number
  kind: NotifKind
  message: string
  read: boolean
  createdAt: string
}

/* ───────────── offline demo (only when the backend is down) ───────────── */
export function demoTasks(): Task[] {
  const now = new Date()
  const at = (days: number, h: number, m = 0) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, h, m).getTime()
  const mk = (id: string, title: string, subject: string, level: Task["level"], deadline: number, subs: string[], done: number): Task => ({
    id,
    title,
    subject,
    level,
    deadline,
    reminder: true,
    subtasks: subs.map((s, i) => ({ title: s, done: i < done })),
    attachments: [],
    doneAt: done === subs.length ? deadline : null,
  })
  return [
    mk("d1", "Tugas 3 — Integral Parsial", "kalkulus", 1, at(1, 23, 59), ["Baca modul integral parsial", "Kerjakan soal 1–5", "Kerjakan soal 6–10", "Scan & kumpulkan"], 2),
    mk("d2", "ERD Sistem Perpustakaan", "basdat", 2, at(2, 17), ["Identifikasi entitas", "Tentukan relasi & kardinalitas", "Gambar ERD", "Review dengan asdos"], 1),
    mk("d3", "Laporan Praktikum 4", "fisika", 1, at(0, 21), ["Olah data bandul", "Tulis pembahasan"], 1),
    mk("d4", "Lab 09 — Polymorphism", "ddp", 1, at(-1, 20), ["Baca soal", "Implementasi kelas", "Unit test", "Submit"], 1),
    mk("d5", "Essay Argumentative", "english", 0, at(6, 10), ["Pilih topik", "Outline", "Draft", "Revisi"], 1),
    mk("d6", "Tugas Statistika Deskriptif", "statistik", 1, at(-2, 9), ["Hitung ukuran pemusatan", "Buat histogram"], 2),
    mk("d7", "Kuis Graf & Pohon", "matdis", 0, at(-3, 9), ["Kerjakan kuis"], 1),
    mk("d8", "Refleksi Etika MPKT", "psikologi", 0, at(3, 23, 59), ["Baca materi etika", "Tulis refleksi 500 kata"], 0),
  ]
}

export function demoNotifs(): Notif[] {
  const iso = new Date().toISOString()
  return [
    {
      id: -1,
      kind: "reminder",
      message: "Laporan Praktikum 4: sisa beberapa jam lagi (pengingat 6 jam).",
      read: false,
      createdAt: iso,
    },
    {
      id: -2,
      kind: "late",
      message: "Lab 09 — Polymorphism sudah lewat deadline.",
      read: false,
      createdAt: iso,
    },
    {
      id: -3,
      kind: "reminder",
      message: "Tugas 3 — Integral Parsial: sisa 1 hari lagi (pengingat H-1).",
      read: false,
      createdAt: iso,
    },
  ]
}
