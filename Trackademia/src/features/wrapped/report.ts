export type SemesterTerm = "Ganjil" | "Genap"

export type Wrapped = {
  term: SemesterTerm
  start: string
  end: string
  ended: boolean
  completed: number
  courseRanking: { key: string; course: string; tasks: number }[]
  topCourse: string | null
  onTimeCount: number
  onTimeRate: number | null
  averageLeadMinutes: number | null
  productiveDay: string | null
  weekdayCounts: number[]
  peakHour: number | null
  peakHourCount: number
  focusMinutes: number
  focusSessions: number
  focusByCourse: { course: string; minutes: number }[]
  files: number
  taskFiles: number
  persona: string
}

export const chapters = ["Pembuka", "Tugas selesai", "Peringkat matkul", "Deadline", "Ritme tugas", "Waktu fokus", "Arsip", "Kartu semester"] as const
export const num = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 1 })
export const two = (n: number) => String(n).padStart(2, "0")

export function duration(minutes: number) {
  const rounded = Math.round(Math.abs(minutes))
  if (minutes !== 0 && rounded === 0) return "<1 menit"
  const hours = Math.floor(rounded / 60)
  const rest = rounded % 60
  if (!hours) return `${rest} menit`
  return rest ? `${num(hours)} jam ${rest} menit` : `${num(hours)} jam`
}

export function lead(minutes: number | null) {
  if (minutes === null) return "Belum ada tugas selesai"
  if (minutes === 0) return "Tepat saat deadline"
  return `${duration(minutes)} ${minutes > 0 ? "lebih awal" : "terlambat"}`
}

export function period(w: Wrapped) {
  const from = new Date(w.start + "T00:00:00Z")
  const last = new Date(w.end + "T00:00:00Z")
  last.setUTCDate(last.getUTCDate() - 1)
  const options = { day: "numeric", month: "short", timeZone: "UTC" } as const
  const sameYear = from.getUTCFullYear() === last.getUTCFullYear()
  return [
    from.toLocaleDateString("id-ID", { ...options, year: sameYear ? undefined : "numeric" }),
    last.toLocaleDateString("id-ID", { ...options, year: "numeric" }),
  ].join(" – ")
}

export async function downloadCard(w: Wrapped) {
  const canvas = document.createElement("canvas")
  canvas.width = 1080
  canvas.height = 1350
  const c = canvas.getContext("2d")
  if (!c) throw new Error("Gambar belum bisa dibuat di browser ini.")
  const loop = new Image()
  loop.src = "/wrapped/semester-loop.webp"
  await loop.decode()
  c.fillStyle = "#191321"
  c.fillRect(0, 0, 1080, 1350)
  c.fillStyle = "#bda2ff"
  c.fillRect(0, 0, 1080, 500)
  c.drawImage(loop, 615, 45, 460, 460)
  function line(value: string, x: number, y: number, font: string, color: string, width = 930) {
    if (!c) return
    c.font = font
    c.fillStyle = color
    c.fillText(value, x, y, width)
  }
  line("Trackademia", 66, 88, "bold 34px sans-serif", "#211730")
  line("Semester", 60, 272, "bold 112px sans-serif", "#211730", 610)
  line("Wrapped.", 62, 391, "italic 140px Georgia", "#211730", 595)
  line(`Semester ${w.term} · ${period(w)}`, 66, 460, "28px sans-serif", "#211730", 585)
  line(w.persona, 64, 603, "bold 55px sans-serif", "#d5fc69")
  const topCourses = w.courseRanking.filter(row => row.tasks === w.courseRanking[0]?.tasks)
  const busiestDays = w.weekdayCounts.filter(count => count > 0 && count === Math.max(...w.weekdayCounts))
  const top = w.topCourse && topCourses.length > 1 ? `${w.topCourse} + ${topCourses.length - 1} lainnya` : w.topCourse
  const day = w.productiveDay && busiestDays.length > 1 ? `${w.productiveDay} + ${busiestDays.length - 1} lainnya` : w.productiveDay
  const rows = [
    ["Tugas selesai", num(w.completed)],
    ["Matkul dengan tugas terbanyak", top ?? "Belum ada data"],
    ["Tepat waktu", w.onTimeRate === null ? "Belum ada data" : num(w.onTimeRate) + "%"],
    ["Rata-rata terhadap deadline", lead(w.averageLeadMinutes)],
    ["Hari paling produktif", day ?? "Belum ada data"],
    ["Waktu fokus", duration(w.focusMinutes)],
    ["File diarsipkan", num(w.files)],
  ]
  rows.forEach(([label, value], i) => {
    const y = 694 + i * 83
    line(label, 66, y, "28px sans-serif", "#cbbfd6", 450)
    c.textAlign = "right"
    line(value, 1014, y, "bold 35px sans-serif", "#fffaf1", 480)
    c.textAlign = "left"
    c.fillStyle = "#44394e"
    c.fillRect(66, y + 21, 948, 1)
  })
  line(w.ended ? "Laporan akhir semester" : "Pratinjau semester berjalan", 66, 1300, "26px sans-serif", "#cbbfd6")
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"))
  if (!blob) throw new Error("Gambar belum bisa diunduh. Coba lagi.")
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = `trackademia-wrapped-${w.start}.png`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
