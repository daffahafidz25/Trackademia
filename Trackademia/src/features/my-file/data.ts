export const DOC_TYPES = ["Materi", "Kuis", "Soal Ujian", "Catatan", "Referensi"] as const
/** Default types + any custom type the user adds (see catalog.tsx). */
export type DocType = string

/** Each document type maps to one of the 8 curated palette tokens. */
export const TYPE_TONE: Record<(typeof DOC_TYPES)[number], string> = {
  Materi: "sky",
  Kuis: "amber",
  "Soal Ujian": "rose",
  Catatan: "emerald",
  Referensi: "violet",
}

export type Ext = "pdf" | "docx" | "pptx" | "md" | "jpg" | "xlsx"

export type FileItem = {
  id: string
  name: string
  ext: Ext
  /** SUBJECTS key or a custom matkul key (catalog.tsx) */
  subject: string
  type: DocType
  sizeKb: number
  updated: string
  /** sort key — higher = newer */
  ts: number
  pages: number
  source: { kind: "upload" } | { kind: "tugas"; task: string }
  fresh?: boolean
  /** real bytes stored on the server (demo rows have none) */
  hasContent?: boolean
  /** added in the last 7 days (set when mapped from the API) */
  recent?: boolean
  /** "Semester 1" — the semester folder the file was stored in */
  semester?: string
  /** copy in Google Drive */
  driveLink?: string
  driveStatus?: "synced" | "error"
}

/** demo (offline) label only — real accounts get the semester from their angkatan (useSemester) */
export const DEMO_SEMESTER = "Semester 3"

export const INITIAL_FILES: FileItem[] = [
  { id: "f1", name: "UTS-BasDat-2025", ext: "pdf", subject: "basdat", type: "Soal Ujian", sizeKb: 1840, updated: "2 jam lalu", ts: 98, pages: 6, source: { kind: "upload" } },
  { id: "f2", name: "Materi-Normalisasi-3NF", ext: "pdf", subject: "basdat", type: "Materi", sizeKb: 3420, updated: "5 jam lalu", ts: 96, pages: 24, source: { kind: "upload" } },
  { id: "f3", name: "Lampiran-ERD-Perpustakaan", ext: "pdf", subject: "basdat", type: "Catatan", sizeKb: 612, updated: "Kemarin", ts: 92, pages: 3, source: { kind: "tugas", task: "ERD Sistem Perpustakaan" } },
  { id: "f4", name: "Kuis-2-Limit-Turunan", ext: "docx", subject: "kalkulus", type: "Kuis", sizeKb: 284, updated: "Kemarin", ts: 90, pages: 4, source: { kind: "upload" } },
  { id: "f5", name: "Slide-Integral-Tentu", ext: "pptx", subject: "kalkulus", type: "Materi", sizeKb: 5120, updated: "20 Nov", ts: 86, pages: 32, source: { kind: "upload" } },
  { id: "f6", name: "Catatan-OOP-Inheritance", ext: "md", subject: "ddp", type: "Catatan", sizeKb: 46, updated: "20 Nov", ts: 85, pages: 2, source: { kind: "upload" } },
  { id: "f7", name: "Lab08-Soal-BankAccount", ext: "pdf", subject: "ddp", type: "Soal Ujian", sizeKb: 402, updated: "19 Nov", ts: 82, pages: 5, source: { kind: "tugas", task: "Lab 08 — OOP Bank Account" } },
  { id: "f8", name: "Ref-Elmasri-Navathe-7e", ext: "pdf", subject: "basdat", type: "Referensi", sizeKb: 18240, updated: "18 Nov", ts: 80, pages: 1280, source: { kind: "upload" } },
  { id: "f9", name: "Laporan-Praktikum-4-Bandul", ext: "docx", subject: "fisika", type: "Catatan", sizeKb: 920, updated: "18 Nov", ts: 79, pages: 9, source: { kind: "tugas", task: "Laporan Praktikum 4" } },
  { id: "f10", name: "Rumus-Kinematika", ext: "jpg", subject: "fisika", type: "Catatan", sizeKb: 1310, updated: "17 Nov", ts: 77, pages: 1, source: { kind: "upload" } },
  { id: "f11", name: "UTS-Matdis-2024", ext: "pdf", subject: "matdis", type: "Soal Ujian", sizeKb: 760, updated: "15 Nov", ts: 74, pages: 4, source: { kind: "upload" } },
  { id: "f12", name: "Materi-Graf-dan-Pohon", ext: "pdf", subject: "matdis", type: "Materi", sizeKb: 2980, updated: "14 Nov", ts: 72, pages: 41, source: { kind: "upload" } },
  { id: "f13", name: "Kuis-Distribusi-Normal", ext: "pdf", subject: "statistik", type: "Kuis", sizeKb: 330, updated: "12 Nov", ts: 70, pages: 3, source: { kind: "upload" } },
  { id: "f14", name: "Dataset-Survei-Kelas", ext: "xlsx", subject: "statistik", type: "Referensi", sizeKb: 148, updated: "12 Nov", ts: 69, pages: 1, source: { kind: "tugas", task: "Tugas Statistika Deskriptif" } },
  { id: "f15", name: "Essay-Draft-Academic-Writing", ext: "docx", subject: "english", type: "Catatan", sizeKb: 88, updated: "10 Nov", ts: 66, pages: 3, source: { kind: "tugas", task: "Essay Argumentative" } },
  { id: "f16", name: "Materi-MPKT-Etika", ext: "pdf", subject: "psikologi", type: "Materi", sizeKb: 2210, updated: "8 Nov", ts: 62, pages: 18, source: { kind: "upload" } },
  { id: "f17", name: "Ref-Stewart-Calculus", ext: "pdf", subject: "kalkulus", type: "Referensi", sizeKb: 24800, updated: "2 Nov", ts: 55, pages: 1368, source: { kind: "upload" } },
]

/** Arrives a few seconds after load to demo auto-sync from the Tugas page. */
export const SYNCED_LATER: FileItem = {
  id: "f-sync",
  name: "Lampiran-Tugas3-Integral-Parsial",
  ext: "pdf",
  subject: "kalkulus",
  type: "Catatan",
  sizeKb: 1180,
  updated: "Baru saja",
  ts: 100,
  pages: 4,
  source: { kind: "tugas", task: "Tugas 3 — Integral Parsial" },
  fresh: true,
}

export const OLD_SEMESTERS = [
  { name: "Semester 2", subjects: ["Kalkulus 1", "PSD", "Fisika Mekanika"], count: 64 },
  { name: "Semester 1", subjects: ["MPKT A", "Matdas", "Pengantar SI"], count: 41 },
]

export function formatSize(kb: number) {
  if (kb >= 1024) return `${(kb / 1024).toFixed(1)} MB`
  return `${kb} KB`
}
