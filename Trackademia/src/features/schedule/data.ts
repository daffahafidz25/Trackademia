import type { Tone } from "@/components/shared/courses"
import type { SubjectKey } from "@/components/shared/primitives"

/* ───────────────────────────── Types ───────────────────────────── */
export const CLASS_TYPES = ["Kuliah", "Praktikum", "Tutorial", "Asistensi"] as const
export type ClassType = (typeof CLASS_TYPES)[number]

export const DAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"] as const
export const DAYS_SHORT = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"] as const
/** 0 = Senin … 6 = Minggu */
export type DayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6
export const WEEK: DayIndex[] = [0, 1, 2, 3, 4, 5, 6]

export const REMINDERS = [0, 10, 15, 30, 60] as const
export type Reminder = (typeof REMINDERS)[number]

export type Session = {
  id: string
  /** SUBJECTS key or a custom matkul key (components/shared/courses); "" = kegiatan (bukan jadwal kuliah) */
  subject: string
  /** kegiatan only: its own name + palette color (a kuliah takes both from its matkul) */
  title?: string
  tone?: Tone
  /** kegiatan only: the one date it happens on ("YYYY-MM-DD"; `day` is its weekday). A kuliah repeats weekly. */
  date?: string
  /** default ClassType or a custom jenis pertemuan */
  type: string
  day: DayIndex
  /** minutes from 00:00 */
  start: number
  end: number
  room: string
  note?: string
  reminder: Reminder
  synced: boolean
  /** event exists in Google Calendar (from the API) */
  gcalLinked?: boolean
  fresh?: boolean
}

export type Course = { code: string; name: string; sks: number; lecturer: string; klass: string }

/* ───────────────────────────── Semester ───────────────────────────── */
/* Masa perkuliahan comes from the user (Pengaturan → Akademik): useSemesterDates() in components/shared/user. */

/** Grid range in minutes: 07:00 – 18:00 is the kuliah day; the grid runs on to DAY_END (evening shaded). */
export const GRID_START = 7 * 60
export const GRID_END = 18 * 60
/** Hours a session may use at all (kelas malam, rapat organisasi, les …). */
export const DAY_START = 6 * 60
export const DAY_END = 23 * 60

/** Visible grid range: 07:00 (earlier when a session starts before it) until 23:00 — after that, waktunya istirahat. */
export function gridRange(sessions: Pick<Session, "start">[]) {
  const first = Math.min(GRID_START, ...sessions.map((s) => s.start))
  return { start: Math.max(DAY_START, Math.floor(first / 60) * 60), end: DAY_END }
}

/* ───────────────────────────── Dummy data ───────────────────────────── */
export const COURSES: Record<SubjectKey, Course> = {
  kalkulus: { code: "CSGE601012", name: "Kalkulus 2", sks: 3, lecturer: "Dr. Hendra Wijaya", klass: "Kelas B" },
  basdat: { code: "CSGE602070", name: "Basis Data", sks: 4, lecturer: "Dr. Rina Kusumawati", klass: "Kelas A" },
  ddp: { code: "CSGE601021", name: "Dasar-Dasar Pemrograman 2", sks: 4, lecturer: "Bayu Prasetyo, M.Kom.", klass: "Kelas C" },
  fisika: { code: "SCFI601002", name: "Fisika Dasar 2", sks: 3, lecturer: "Prof. Lestari Anggraini", klass: "Kelas A" },
  matdis: { code: "CSGE601011", name: "Matematika Diskret 2", sks: 3, lecturer: "Dimas Haryanto, Ph.D.", klass: "Kelas B" },
  psikologi: { code: "UIGE600003", name: "MPKT", sks: 3, lecturer: "Tim Dosen MPKT", klass: "Kelas 12" },
  statistik: { code: "CSGE602013", name: "Statistika & Probabilitas", sks: 3, lecturer: "Maya Puspitasari, M.Si.", klass: "Kelas A" },
  english: { code: "UIGE600010", name: "Bahasa Inggris Akademik", sks: 2, lecturer: "Sarah Hutapea, M.A.", klass: "Kelas 07" },
}

const t = (h: number, m = 0) => h * 60 + m

export const INITIAL_SESSIONS: Session[] = [
  // Senin
  { id: "s1", subject: "kalkulus", type: "Kuliah", day: 0, start: t(8), end: t(9, 40), room: "Gd. A · R. 2.2301", reminder: 15, synced: true },
  { id: "s2", subject: "english", type: "Kuliah", day: 0, start: t(13), end: t(14, 40), room: "Gd. B · R. 3.1104", reminder: 15, synced: true },
  // Selasa
  { id: "s3", subject: "ddp", type: "Kuliah", day: 1, start: t(8), end: t(9, 40), room: "Auditorium Fasilkom", reminder: 15, synced: true },
  { id: "s4", subject: "statistik", type: "Kuliah", day: 1, start: t(10), end: t(11, 40), room: "Gd. A · R. 2.2405", reminder: 10, synced: true },
  { id: "s5", subject: "ddp", type: "Praktikum", day: 1, start: t(13), end: t(15, 30), room: "Lab Komputer 1", reminder: 30, synced: true, note: "Bawa laptop, Lab 09 dikumpulkan di akhir sesi." },
  // Rabu
  { id: "s6", subject: "matdis", type: "Kuliah", day: 2, start: t(8), end: t(9, 40), room: "Gd. A · R. 2.2302", reminder: 15, synced: true },
  { id: "s7", subject: "basdat", type: "Kuliah", day: 2, start: t(10), end: t(11, 40), room: "Gd. A · R. 2.2301", reminder: 15, synced: true },
  { id: "s8", subject: "psikologi", type: "Kuliah", day: 2, start: t(13), end: t(15, 30), room: "Gd. Pusat · R. MPKT 4", reminder: 30, synced: true },
  // Kamis
  { id: "s9", subject: "fisika", type: "Kuliah", day: 3, start: t(8), end: t(9, 40), room: "Gd. MIPA · R. C101", reminder: 30, synced: true },
  { id: "s10", subject: "fisika", type: "Praktikum", day: 3, start: t(13), end: t(15), room: "Lab Fisika Dasar", reminder: 30, synced: true, note: "Modul 5: Optika — jas lab wajib." },
  { id: "s11", subject: "kalkulus", type: "Tutorial", day: 3, start: t(15, 30), end: t(16, 20), room: "Gd. A · R. 2.2201", reminder: 10, synced: false },
  // Jumat
  { id: "s12", subject: "statistik", type: "Tutorial", day: 4, start: t(8), end: t(9, 40), room: "Gd. A · R. 2.2405", reminder: 10, synced: true },
  { id: "s13", subject: "basdat", type: "Asistensi", day: 4, start: t(9), end: t(10, 30), room: "Lab Komputer 2", reminder: 15, synced: false },
  { id: "s14", subject: "matdis", type: "Tutorial", day: 4, start: t(13, 30), end: t(14, 20), room: "Gd. A · R. 2.2302", reminder: 10, synced: true },
]

/** Tugas terkait per matkul (preview — data penuh ada di fitur Tugas). */
export const RELATED_TASKS: Partial<Record<string, { title: string; due: string; pct: number }[]>> = {
  basdat: [{ title: "ERD Sistem Perpustakaan", due: "Jum, 23:59", pct: 60 }],
  kalkulus: [{ title: "Tugas 3 — Integral Parsial", due: "Kam, 23:59", pct: 35 }],
  ddp: [{ title: "Lab 09 — Polymorphism", due: "Sel, 15:30", pct: 80 }],
  fisika: [{ title: "Laporan Praktikum 4", due: "Besok, 23:59", pct: 90 }],
  english: [{ title: "Essay Argumentative", due: "Sen depan", pct: 20 }],
  statistik: [{ title: "Tugas Statistika Deskriptif", due: "Sab, 12:00", pct: 50 }],
}

/* ───────────────────────────── Helpers ───────────────────────────── */
export const pad = (n: number) => String(n).padStart(2, "0")
export const fmt = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`
export const fmtRange = (s: Pick<Session, "start" | "end">) => `${fmt(s.start)}–${fmt(s.end)}`
export const parseTime = (v: string) => {
  const [h, m] = v.split(":").map(Number)
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : NaN
}
export function fmtDuration(min: number) {
  const h = Math.floor(min / 60)
  const m = min % 60
  if (!h) return `${m} mnt`
  return m ? `${h} j ${m} mnt` : `${h} jam`
}

export const overlaps = (a: Pick<Session, "day" | "start" | "end" | "date">, b: Pick<Session, "day" | "start" | "end" | "date">) =>
  // two kegiatan on different dates never meet, even on the same weekday
  !(a.date && b.date && a.date !== b.date) && a.day === b.day && a.start < b.end && b.start < a.end

/** Ids of sessions that collide with at least one other session. */
export function conflictIds(list: Session[]) {
  const ids = new Set<string>()
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++)
      if (overlaps(list[i], list[j])) {
        ids.add(list[i].id)
        ids.add(list[j].id)
      }
  return ids
}

/** Side-by-side lane layout for overlapping blocks within one day. */
export function layoutLanes(day: Session[]) {
  const sorted = [...day].sort((a, b) => a.start - b.start || b.end - a.end)
  const out = new Map<string, { lane: number; lanes: number }>()
  let cluster: Session[] = []
  let clusterEnd = -1
  let laneEnds: number[] = []
  const flush = () => {
    const lanes = laneEnds.length
    cluster.forEach((s) => out.set(s.id, { ...out.get(s.id)!, lanes }))
    cluster = []
    laneEnds = []
  }
  for (const s of sorted) {
    if (s.start >= clusterEnd && cluster.length) flush()
    let lane = laneEnds.findIndex((e) => e <= s.start)
    if (lane === -1) {
      lane = laneEnds.length
      laneEnds.push(s.end)
    } else laneEnds[lane] = s.end
    out.set(s.id, { lane, lanes: 1 })
    cluster.push(s)
    clusterEnd = Math.max(clusterEnd, s.end)
  }
  if (cluster.length) flush()
  return out
}

/** Monday of the week containing `d` (local time). */
export function mondayOf(d: Date) {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const dow = (m.getDay() + 6) % 7
  m.setDate(m.getDate() - dow)
  return m
}
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
/** 0 = Senin … 6 = Minggu */
export const dayIndexOf = (d: Date) => (d.getDay() + 6) % 7

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"]
export const MONTHS_LONG = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"]
export const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
/** "2026-12-06" for <input type="date"> (local) */
export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
export const fmtDate = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()]}`
/** "Jumat, 11 Des 2026" for a kegiatan's date ("YYYY-MM-DD") */
export const fmtEventDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  const date = new Date(y, m - 1, d)
  return `${DAYS[(date.getDay() + 6) % 7]}, ${d} ${MONTHS[m - 1]} ${y}`
}
export function fmtWeekRange(monday: Date, days: number) {
  const end = addDays(monday, days - 1)
  return monday.getMonth() === end.getMonth()
    ? `${monday.getDate()}–${end.getDate()} ${MONTHS[end.getMonth()]} ${end.getFullYear()}`
    : `${fmtDate(monday)} – ${fmtDate(end)} ${end.getFullYear()}`
}

/* iCalendar export lives in the backend: GET /api/sessions/export.ics (app/routers/schedule.py). */

/* ───────────────────────────── Live status ───────────────────────────── */
/** Day (0 = Senin … 6 = Minggu) and minute of the day. */
export type Clock = { day: number; min: number }
export const clockOf = (d: Date): Clock => ({ day: dayIndexOf(d), min: d.getHours() * 60 + d.getMinutes() })

export type Status = "live" | "past" | "upcoming"
export function statusOf(s: Session, c: Clock | null): Status {
  if (!c) return "upcoming"
  if (s.day < c.day || (s.day === c.day && s.end <= c.min)) return "past"
  if (s.day === c.day && s.start <= c.min) return "live"
  return "upcoming"
}

/** Session in progress (if any) and the next one to start, searching up to a week ahead. */
export function nextUp(list: Session[], c: Clock) {
  const live = list.find((s) => s.day === c.day && s.start <= c.min && c.min < s.end) ?? null
  for (let k = 0; k < 8; k++) {
    const day = (c.day + k) % 7
    const cand = list
      .filter((s) => s.day === day && (k > 0 || s.start > c.min))
      .sort((a, b) => a.start - b.start)[0]
    if (cand) return { live, next: cand, inMin: k * 1440 + cand.start - c.min, inDays: k }
  }
  return { live, next: null, inMin: 0, inDays: 0 }
}

export function fmtCountdown(min: number) {
  if (min < 60) return `${min} mnt`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m ? `${h} j ${m} mnt` : `${h} jam`
}

/** "3 kelas · 1 kegiatan" — a kegiatan (subject "") is not a kelas. */
export const countLabel = (list: Pick<Session, "subject">[]) => {
  const ev = list.filter((s) => !s.subject).length
  const kelas = list.length - ev
  return [kelas ? `${kelas} kelas` : "", ev ? `${ev} kegiatan` : ""].filter(Boolean).join(" · ")
}
