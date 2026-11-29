import type { Metadata } from "next"
import { ProfilePage } from "@/features/profile/profile-page"

export const metadata: Metadata = {
  title: "Profil — Trackademia",
  description: "Atur username, bio, dan info kuliahmu di Trackademia.",
}

export default function Page() {
  return <ProfilePage />
}
