import type { Metadata } from "next"
import { FocusPage } from "@/features/focus-timer/focus-page"

export const metadata: Metadata = {
  title: "Focus Timer — Trackademia",
  description: "Pomodoro dan durasi kustom dengan alarm, terhubung ke tugas, tetap jalan di semua halaman.",
}

export default function Page() {
  return <FocusPage />
}
