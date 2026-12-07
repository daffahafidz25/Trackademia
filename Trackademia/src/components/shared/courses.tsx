"use client"

import { createContext, useContext, useMemo, type ReactNode } from "react"
import { api } from "@/lib/api"
import { cn } from "@/lib/utils"
import { useRemoteList } from "./backend"
import { SUBJECTS } from "./primitives"

/**
 * Shared mata-kuliah catalog (My File + Jadwal Kuliah): the 8 curated defaults plus anything the user adds.
 * Mounted once in the app shell so a matkul added on one page shows up on the other. Synced with the Python backend
 * (`/api/courses`); falls back to the defaults in memory when the backend is offline.
 */

/** The 8 curated palette tokens — custom labels must use one of these (Design Brief). */
export const TONES = ["cobalt", "indigo", "violet", "sky", "teal", "emerald", "amber", "rose"] as const
export type Tone = (typeof TONES)[number]
export const toneVar = (t: string) => `var(--mk-${t})`
export const TONE_LABEL: Record<Tone, string> = { cobalt: "Kobalt", indigo: "Indigo", violet: "Violet", sky: "Langit", teal: "Teal", emerald: "Zamrud", amber: "Amber", rose: "Mawar" }
export const MAX_NAME = 32

/** Optional academic details (used by Jadwal Kuliah). */
export type CourseMeta = { fullName?: string; code?: string; sks?: number; lecturer?: string; klass?: string; room?: string }
export type Course = CourseMeta & { key: string; name: string; color: string; tone?: string; custom?: boolean; unknown?: boolean }
/** label for tugas & files whose matkul was deleted (they are kept, not deleted with it) */
export const UNKNOWN_COURSE = "Mata kuliah tidak diketahui"
/** filter value that matches every tugas / file of a deleted matkul */
export const UNKNOWN_KEY = "__unknown"
type ApiCourse = { key: string; name: string; tone: string; fullName: string | null; code: string | null; sks: number | null; lecturer: string | null; klass: string | null; room: string | null; isDefault: boolean }

export type Result = { ok: true; value: string } | { ok: false; error: string }

const BASE: Course[] = Object.entries(SUBJECTS).map(([key, s]) => ({ key, name: s.name, color: s.color }))
const fromApi = (c: ApiCourse): Course => ({
  key: c.key,
  name: c.name,
  tone: c.tone,
  color: toneVar(c.tone),
  fullName: c.fullName ?? undefined,
  code: c.code ?? undefined,
  sks: c.sks ?? undefined,
  lecturer: c.lecturer ?? undefined,
  klass: c.klass ?? undefined,
  room: c.room ?? undefined,
  custom: !c.isDefault,
})

export function validateName(name: string, existing: string[], what: string): Result {
  const v = name.trim().replace(/\s+/g, " ")
  if (!v) return { ok: false, error: `Nama ${what} wajib diisi.` }
  if (v.length > MAX_NAME) return { ok: false, error: `Maksimal ${MAX_NAME} karakter.` }
  if (existing.some((e) => e.toLowerCase() === v.toLowerCase())) return { ok: false, error: `${what[0].toUpperCase() + what.slice(1)} “${v}” sudah ada.` }
  return { ok: true, value: v }
}

/** first palette color not used yet, so new labels stay distinguishable */
export const nextTone = (usedColors: string[]): Tone => TONES.find((t) => !usedColors.includes(toneVar(t)) && !usedColors.includes(t)) ?? TONES[0]

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

type Ctx = {
  courses: Course[]
  courseOf: (key: string) => Course
  addCourse: (c: CourseMeta & { name: string; tone: Tone }) => Result
  /** rename / recolor / change the details of a matkul (shared: Jadwal, My File & Tugas update at once) */
  updateCourse: (key: string, c: CourseMeta & { name: string; tone: Tone }) => Result
  /** delete a matkul: its jadwal go, its tugas & files stay and show as UNKNOWN_COURSE */
  removeCourse: (key: string) => void
  removeAllCourses: () => void
}
const CoursesCtx = createContext<Ctx | null>(null)

export function useCourses() {
  const c = useContext(CoursesCtx)
  if (!c) throw new Error("useCourses must be used inside <CoursesProvider>")
  return c
}

export function CoursesProvider({ children }: { children: ReactNode }) {
  const { list: courses, mutate, loaded } = useRemoteList<ApiCourse, Course>("/api/courses", BASE, fromApi, { waitForServer: true })
  const value = useMemo<Ctx>(() => {
    const byKey = new Map(courses.map((c) => [c.key, c]))
    return {
      courses,
      // a key that is not in the list (any more) belongs to a deleted matkul — until the list has loaded we just don't know yet
      courseOf: (key) => byKey.get(key) ?? { key, name: loaded ? UNKNOWN_COURSE : "…", color: "var(--text-subtle)", unknown: loaded },
      addCourse: ({ name, tone, ...meta }) => {
        const r = validateName(name, courses.map((c) => c.name), "mata kuliah")
        if (!r.ok) return r
        let key = `c-${slug(r.value) || "matkul"}`
        while (byKey.has(key)) key += "-2"
        const clean = Object.fromEntries(Object.entries(meta).filter(([, v]) => v !== undefined && v !== "")) as CourseMeta
        const course: Course = { key, name: r.value, tone, color: toneVar(tone), custom: true, ...clean }
        mutate(
          (l) => [...l, course],
          () => api<ApiCourse>("/api/courses", { method: "POST", json: { key, name: r.value, tone, ...clean } }),
          (row) => mutate((l) => l.map((c) => (c.key === key ? fromApi(row) : c)))
        )
        return { ok: true, value: key }
      },
      updateCourse: (key, { name, tone, ...meta }) => {
        const cur = byKey.get(key)
        if (!cur) return { ok: false, error: "Mata kuliah tidak ditemukan." }
        const r = validateName(name, courses.filter((c) => c.key !== key).map((c) => c.name), "mata kuliah")
        if (!r.ok) return r
        const text = (v?: string) => v?.trim().replace(/\s+/g, " ") || undefined
        const next: Course = {
          ...cur,
          name: r.value,
          tone,
          color: toneVar(tone),
          fullName: text(meta.fullName),
          code: text(meta.code),
          sks: meta.sks && meta.sks > 0 ? meta.sks : undefined,
          lecturer: text(meta.lecturer),
          klass: text(meta.klass),
          room: text(meta.room),
        }
        mutate(
          (l) => l.map((c) => (c.key === key ? next : c)),
          // empty text / null clears a detail on the server
          () =>
            api<ApiCourse>(`/api/courses/${encodeURIComponent(key)}`, {
              method: "PATCH",
              json: { name: next.name, tone, fullName: next.fullName ?? "", code: next.code ?? "", sks: next.sks ?? null, lecturer: next.lecturer ?? "", klass: next.klass ?? "", room: next.room ?? "" },
            }),
          (row) => mutate((l) => l.map((c) => (c.key === key ? fromApi(row) : c)))
        )
        return { ok: true, value: key }
      },
      removeCourse: (key) => mutate((l) => l.filter((c) => c.key !== key), () => api(`/api/courses/${encodeURIComponent(key)}`, { method: "DELETE" })),
      removeAllCourses: () => mutate(() => [], () => api("/api/courses", { method: "DELETE" })),
    }
  }, [courses, mutate, loaded])
  return <CoursesCtx.Provider value={value}>{children}</CoursesCtx.Provider>
}

/** Subject pill (same look as SubjectChip) that also knows custom matkul. */
export function CourseChip({ s, className }: { s: string; className?: string }) {
  const { name, color } = useCourses().courseOf(s)
  return (
    <span
      className={cn("inline-flex max-w-full items-center gap-1.5 rounded-pill px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap", className)}
      style={{
        color: `color-mix(in oklab, ${color} 72%, var(--text-strong))`,
        background: `color-mix(in oklab, ${color} 13%, transparent)`,
        boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${color} 22%, transparent)`,
      }}
    >
      <span className="size-1.5 shrink-0 rounded-full" style={{ background: color }} />
      <span className="truncate">{name}</span>
    </span>
  )
}
