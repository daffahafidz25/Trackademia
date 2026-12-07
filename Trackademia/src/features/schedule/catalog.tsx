"use client"

import { createContext, useContext, useMemo, type ReactNode } from "react"
import { useRemoteList } from "@/components/shared/backend"
import { toneVar, useCourses, validateName, type CourseMeta, type Result, type Tone } from "@/components/shared/courses"
import { api } from "@/lib/api"
import type { SubjectKey } from "@/components/shared/primitives"
import { CLASS_TYPES, COURSES, type Session } from "./data"

/** A mata kuliah as Jadwal Kuliah sees it: shared catalog entry + academic details (defaults filled in). */
export type SchedCourse = {
  key: string
  /** short label (chips, grid blocks) */
  short: string
  /** full name (cards, drawer) */
  name: string
  color: string
  code: string
  sks: number
  lecturer: string
  klass: string
  /** ruang default — isian awal untuk jadwal baru matkul ini */
  room: string
  custom?: boolean
  /** a kegiatan (bukan jadwal kuliah): name + color of its own, no matkul behind it */
  event?: boolean
}
export type ClassTypeDef = { name: string; custom?: boolean }

type Ctx = {
  courses: SchedCourse[]
  course: (key: string) => SchedCourse
  /** label + color of a session: its matkul, or the kegiatan's own name & tone */
  ofSession: (s: Pick<Session, "subject" | "title" | "tone">) => SchedCourse
  types: ClassTypeDef[]
  addCourse: (c: CourseMeta & { name: string; tone: Tone }) => Result
  updateCourse: (key: string, c: CourseMeta & { name: string; tone: Tone }) => Result
  removeCourse: (key: string) => void
  addType: (name: string) => Result
  removeType: (name: string) => void
}
const SchedCtx = createContext<Ctx | null>(null)

export function useSchedCatalog() {
  const c = useContext(SchedCtx)
  if (!c) throw new Error("useSchedCatalog must be used inside <SchedCatalogProvider>")
  return c
}

type ApiClassType = { name: string; isDefault: boolean }
const BASE_TYPES: ClassTypeDef[] = CLASS_TYPES.map((name) => ({ name }))
const fromApi = (t: ApiClassType): ClassTypeDef => ({ name: t.name, custom: !t.isDefault })

/** "CSGE601012 · Kelas B" — skips details a custom matkul doesn't have. */
export const courseLine = (c: SchedCourse, ...extra: (string | false | undefined)[]) => [c.code, c.klass, ...extra].filter(Boolean).join(" · ")

export const EVENT_TYPE = "Kegiatan"
export const isEvent = (s: Pick<Session, "subject">) => !s.subject
const eventLabel = (title = "Kegiatan", tone: Tone = "cobalt"): SchedCourse => ({ key: "", short: title, name: title, color: toneVar(tone), code: "", sks: 0, lecturer: "", klass: "", room: "", event: true })

export function SchedCatalogProvider({ children }: { children: ReactNode }) {
  const { courses: shared, courseOf, addCourse, updateCourse, removeCourse } = useCourses()
  const { list: types, mutate } = useRemoteList<ApiClassType, ClassTypeDef>("/api/class-types", BASE_TYPES, fromApi, { waitForServer: true })

  const value = useMemo<Ctx>(() => {
    const resolve = (key: string): SchedCourse => {
      const c = courseOf(key)
      const base = COURSES[key as SubjectKey] as (typeof COURSES)[SubjectKey] | undefined
      return {
        key,
        short: c.name,
        name: c.fullName ?? base?.name ?? c.name,
        color: c.color,
        code: c.code ?? base?.code ?? "",
        sks: c.sks ?? base?.sks ?? 0,
        lecturer: c.lecturer ?? base?.lecturer ?? "",
        klass: c.klass ?? base?.klass ?? "",
        room: c.room ?? "",
        custom: c.custom,
      }
    }
    return {
      courses: shared.map((c) => resolve(c.key)),
      course: resolve,
      ofSession: (s) => (s.subject ? resolve(s.subject) : eventLabel(s.title, s.tone)),
      types,
      addCourse,
      updateCourse,
      removeCourse,
      addType: (name) => {
        const r = validateName(name, types.map((t) => t.name), "jenis pertemuan")
        if (r.ok) mutate((l) => [...l, { name: r.value, custom: true }], () => api("/api/class-types", { method: "POST", json: { name: r.value } }))
        return r
      },
      removeType: (name) => mutate((l) => l.filter((t) => t.name !== name), () => api(`/api/class-types/${encodeURIComponent(name)}`, { method: "DELETE" })),
    }
  }, [shared, courseOf, addCourse, updateCourse, removeCourse, types, mutate])

  return <SchedCtx.Provider value={value}>{children}</SchedCtx.Provider>
}
