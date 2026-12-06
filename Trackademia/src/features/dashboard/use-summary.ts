"use client"

import { useEffect, useState } from "react"
import { useBackend } from "@/components/shared/backend"
import { api } from "@/lib/api"
import type { Task } from "@/features/tasks/data"

/** Dashboard numbers, computed by the backend (GET /api/dashboard → app/routers/dashboard.py). */
export type Summary = {
  total: number
  open: number
  late: number
  soon: number
  done: number
  doneWeek: number
  /** 0–100 */
  doneRatio: number
  perCourse: { key: string; open: number }[]
  noCourse: number
}

const EMPTY: Summary = { total: 0, open: 0, late: 0, soon: 0, done: 0, doneWeek: 0, doneRatio: 0, perCourse: [], noCourse: 0 }

/** Offline demo mode (no server): fixed numbers that match the demo task list. */
const OFFLINE_DEMO: Summary = {
  total: 8,
  open: 6,
  late: 1,
  soon: 5,
  done: 2,
  doneWeek: 2,
  doneRatio: 25,
  perCourse: ["kalkulus", "basdat", "fisika", "ddp", "english", "psikologi"].map((key) => ({ key, open: 1 })),
  noCourse: 0,
}

/** Re-fetched whenever the task list changes (add / edit / tick / delete), so the cards stay in step. */
export function useDashboardSummary(tasks: Task[]): Summary {
  const online = useBackend()
  const [summary, setSummary] = useState<Summary>(EMPTY)
  useEffect(() => {
    if (online === null) return
    let cancelled = false
    if (!online) {
      Promise.resolve().then(() => !cancelled && setSummary(OFFLINE_DEMO))
    } else {
      api<Summary>("/api/dashboard")
        .then((s) => !cancelled && setSummary(s))
        .catch(() => {})
    }
    return () => {
      cancelled = true
    }
  }, [online, tasks])
  return summary
}
