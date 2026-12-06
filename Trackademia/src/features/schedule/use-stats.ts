"use client"

import { useEffect, useState } from "react"
import { useBackend } from "@/components/shared/backend"
import { api } from "@/lib/api"
import type { Session } from "./data"

/** Jadwal Kuliah stat cards, computed by the backend (GET /api/sessions/stats → app/routers/schedule.py). */
export type ScheduleStats = {
  courses: { key: string; sks: number }[]
  sks: number
  count: number
  kuliah: number
  other: number
  /** class minutes per day, Senin … Sabtu */
  minutesPerDay: number[]
  hours: number
  busiest: number
  synced: number
  linked: number
  clashPairs: number
  /** kegiatan (bukan jadwal kuliah): only in synced/linked/clashPairs, not in the class numbers */
  events: number
}

const EMPTY: ScheduleStats = { courses: [], sks: 0, count: 0, kuliah: 0, other: 0, minutesPerDay: [0, 0, 0, 0, 0, 0, 0], hours: 0, busiest: 0, synced: 0, linked: 0, clashPairs: 0, events: 0 }

/** Offline demo mode (no server): the numbers of the demo timetable. */
const OFFLINE_DEMO: ScheduleStats = {
  courses: [
    { key: "kalkulus", sks: 3 },
    { key: "english", sks: 2 },
    { key: "ddp", sks: 4 },
    { key: "statistik", sks: 3 },
    { key: "matdis", sks: 3 },
    { key: "basdat", sks: 4 },
    { key: "psikologi", sks: 3 },
    { key: "fisika", sks: 3 },
  ],
  sks: 25,
  count: 14,
  kuliah: 8,
  other: 6,
  minutesPerDay: [200, 350, 350, 270, 240, 0, 0],
  hours: 23.5,
  busiest: 1,
  synced: 12,
  linked: 0,
  clashPairs: 1,
  events: 0,
}

/** Re-fetched whenever the timetable changes (add / move / delete / Google sync). */
export function useScheduleStats(sessions: Session[]): ScheduleStats {
  const online = useBackend()
  const [stats, setStats] = useState<ScheduleStats>(EMPTY)
  useEffect(() => {
    if (online === null) return
    let cancelled = false
    if (!online) {
      Promise.resolve().then(() => !cancelled && setStats(OFFLINE_DEMO))
    } else {
      api<ScheduleStats>("/api/sessions/stats")
        .then((s) => !cancelled && setStats(s))
        .catch(() => {})
    }
    return () => {
      cancelled = true
    }
  }, [online, sessions])
  return stats
}
