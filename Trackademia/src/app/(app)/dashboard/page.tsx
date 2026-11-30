import type { Metadata } from "next"
import { DashboardPage } from "@/features/dashboard/dashboard-page"

export const metadata: Metadata = {
  title: "Dashboard — Trackademia",
  description: "Ringkasan tugas, deadline terdekat, dan notifikasi pengingat.",
}

export default function Page() {
  return <DashboardPage />
}
