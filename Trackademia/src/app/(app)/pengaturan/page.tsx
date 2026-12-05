import type { Metadata } from "next"
import { SettingsPage } from "@/features/settings/settings-page"

export const metadata: Metadata = {
  title: "Pengaturan — Trackademia",
  description: "Tampilan, notifikasi & pengingat, Focus Timer, integrasi Google, dan akun.",
}

export default function Page() {
  return <SettingsPage />
}
