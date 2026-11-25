import type { Metadata } from "next"
import { SchedulePage } from "@/features/schedule/schedule-page"

export const metadata: Metadata = {
  title: "Jadwal Kuliah — Trackademia",
  description: "Jadwal kuliah harian & mingguan, lengkap dengan deteksi bentrok, pengingat, dan sinkron Google Calendar.",
}

export default function Page() {
  return <SchedulePage />
}
