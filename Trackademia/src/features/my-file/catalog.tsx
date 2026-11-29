"use client"

import { createContext, useContext, useMemo, type ReactNode } from "react"
import { useRemoteList } from "@/components/shared/backend"
import { useCourses, validateName, type Course, type Result, type Tone } from "@/components/shared/courses"
import { api } from "@/lib/api"
import { DOC_TYPES, TYPE_TONE } from "./data"

export { CourseChip, MAX_NAME, TONES, toneVar, type Course, type Tone } from "@/components/shared/courses"

export type DocTypeDef = { name: string; tone: string; custom?: boolean }
const BASE_TYPES: DocTypeDef[] = DOC_TYPES.map((name) => ({ name, tone: TYPE_TONE[name] }))
type ApiDocType = { name: string; tone: string; isDefault: boolean }
const fromApi = (t: ApiDocType): DocTypeDef => ({ name: t.name, tone: t.tone, custom: !t.isDefault })

type Ctx = {
  subjects: Course[]
  types: DocTypeDef[]
  subjectOf: (key: string) => Course
  toneOf: (type: string) => string
  addSubject: (name: string, tone: Tone) => Result
  addType: (name: string, tone: Tone) => Result
  removeSubject: (key: string) => void
  removeType: (name: string) => void
}
const CatalogCtx = createContext<Ctx | null>(null)

export function useCatalog() {
  const c = useContext(CatalogCtx)
  if (!c) throw new Error("useCatalog must be used inside <CatalogProvider>")
  return c
}

/** My File view of the catalog: shared mata kuliah (components/shared/courses) + My File's own document types. */
export function CatalogProvider({ children }: { children: ReactNode }) {
  const { courses, courseOf, addCourse, removeCourse } = useCourses()
  const { list: types, mutate } = useRemoteList<ApiDocType, DocTypeDef>("/api/doc-types", BASE_TYPES, fromApi, { waitForServer: true })

  const value = useMemo<Ctx>(() => {
    const toneByType = new Map(types.map((t) => [t.name, t.tone]))
    return {
      subjects: courses,
      types,
      subjectOf: courseOf,
      toneOf: (type) => toneByType.get(type) ?? "cobalt",
      addSubject: (name, tone) => addCourse({ name, tone }),
      addType: (name, tone) => {
        const r = validateName(name, types.map((t) => t.name), "tipe dokumen")
        if (r.ok) mutate((l) => [...l, { name: r.value, tone, custom: true }], () => api("/api/doc-types", { method: "POST", json: { name: r.value, tone } }))
        return r
      },
      removeSubject: removeCourse,
      removeType: (name) => mutate((l) => l.filter((t) => t.name !== name), () => api(`/api/doc-types/${encodeURIComponent(name)}`, { method: "DELETE" })),
    }
  }, [courses, courseOf, addCourse, removeCourse, types, mutate])

  return <CatalogCtx.Provider value={value}>{children}</CatalogCtx.Provider>
}
