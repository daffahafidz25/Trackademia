import type { Metadata } from "next"
import { MyFilePage } from "@/features/my-file/my-file-page"

export const metadata: Metadata = {
  title: "My File — Trackademia",
  description: "Arsip materi, soal ujian, dan lampiran tugas per mata kuliah, tersinkron dengan Google Drive.",
}

export default function Page() {
  return <MyFilePage />
}
