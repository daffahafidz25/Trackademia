"use client"

import { useEffect, useState } from "react"
import { useBackend } from "@/components/shared/backend"
import { api } from "@/lib/api"

/** My File stat cards, computed by the backend (GET /api/files/stats → app/routers/files.py). */
export type FileStats = {
  total: number
  perCourse: { key: string; count: number }[]
  sizeKb: number
  fromTask: number
  addedWeek: number
  /** files added this week per weekday, Senin … Minggu (WIB) */
  addedPerDay: number[]
}

const EMPTY: FileStats = { total: 0, perCourse: [], sizeKb: 0, fromTask: 0, addedWeek: 0, addedPerDay: [0, 0, 0, 0, 0, 0, 0] }

/** Offline demo mode (no server): numbers of the demo file list. */
const OFFLINE_DEMO: FileStats = {
  total: 18,
  perCourse: [
    { key: "kalkulus", count: 4 },
    { key: "basdat", count: 4 },
    { key: "ddp", count: 2 },
    { key: "fisika", count: 2 },
    { key: "matdis", count: 2 },
    { key: "psikologi", count: 1 },
    { key: "statistik", count: 2 },
    { key: "english", count: 1 },
  ],
  sizeKb: 64690,
  fromTask: 6,
  addedWeek: 0,
  addedPerDay: [0, 0, 0, 0, 0, 0, 0],
}

/** Re-fetched whenever the file list changes (upload / move / delete / task attachment). */
export function useFileStats(files: unknown[]): FileStats {
  const online = useBackend()
  const [stats, setStats] = useState<FileStats>(EMPTY)
  useEffect(() => {
    if (online === null) return
    let cancelled = false
    if (!online) {
      Promise.resolve().then(() => !cancelled && setStats(OFFLINE_DEMO))
    } else {
      api<FileStats>("/api/files/stats")
        .then((s) => !cancelled && setStats(s))
        .catch(() => {})
    }
    return () => {
      cancelled = true
    }
  }, [online, files])
  return stats
}
