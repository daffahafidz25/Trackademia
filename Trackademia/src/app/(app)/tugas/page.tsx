import type { Metadata } from "next"
import { TasksPage } from "@/features/tasks/tasks-page"

export const metadata: Metadata = {
  title: "Tugas — Trackademia",
  description: "Daftar tugas kuliah dengan sub-tugas, progres, lampiran, dan pengingat deadline.",
}

export default function Page() {
  return <TasksPage />
}
