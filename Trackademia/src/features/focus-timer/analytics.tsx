"use client"
import { useFocusTimer } from "./timer"
import { useNow } from "@/hooks/use-now"

export function FocusAnalytics() {
  const { log } = useFocusTimer()
  const now = useNow(60000)?.getTime() ?? 0
  // WIB calendar boundaries independent of the device time zone.
  const day = now ? Math.floor((now + 7 * 3600000) / 86400000) * 86400000 - 7 * 3600000 : 0
  const week = day - ((new Date(day + 7 * 3600000).getUTCDay() + 6) % 7) * 86400000
  const today = now ? log.filter((x) => x.at >= day && x.at <= now) : []
  const rows = now ? log.filter((x) => x.at >= week && x.at <= now) : []
  const total = rows.reduce((s, x) => s + x.min, 0)
  const groups = new Map<string, number>()
  for (const x of rows) groups.set(x.course ?? "Tanpa mata kuliah", (groups.get(x.course ?? "Tanpa mata kuliah") ?? 0) + x.min)
  const fmt = (m: number) => `${Math.floor(m / 60)}j ${Math.round(m % 60)}m`
  return (
    <section className="surface mb-5 rounded-xl p-5">
      <h2 className="text-base font-bold text-strong">Analitik fokus</h2>
      <p className="text-xs text-subtle">Sesi selesai · minggu ini (WIB)</p>
      <div className="my-4 grid grid-cols-2 gap-3">
        <div>
          <p className="text-xs text-subtle">Hari ini</p>
          <p className="text-xl font-bold text-strong">{fmt(today.reduce((s, x) => s + x.min, 0))}</p>
        </div>
        <div>
          <p className="text-xs text-subtle">Minggu ini</p>
          <p className="text-xl font-bold text-strong">{fmt(total)}</p>
        </div>
      </div>
      {[...groups]
        .sort((a, b) => b[1] - a[1])
        .map(([name, minutes]) => (
          <div key={name} className="mb-2">
            <div className="flex justify-between text-xs text-body">
              <span>{name}</span>
              <span>{fmt(minutes)}</span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-muted">
              <div className="h-2 rounded-full bg-blue-500" style={{ width: `${(minutes / total) * 100}%` }} />
            </div>
          </div>
        ))}
      {!total && <p className="text-sm text-subtle">Belum ada sesi minggu ini.</p>}
    </section>
  )
}

export function TaskFocusHistory({ taskId }: { taskId: string }) {
  const { log } = useFocusTimer()
  const rows = log.filter((x) => x.taskId === taskId).sort((a, b) => b.at - a.at)
  return (
    <section className="rounded-xl border border-line p-4">
      <h3 className="text-sm font-bold text-strong">Riwayat fokus · {rows.reduce((s, x) => s + x.min, 0)} menit</h3>
      {rows.length ? (
        rows.map((x, i) => (
          <p className="mt-1 text-xs text-body" key={x.id ?? i}>
            {new Date(x.at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} · {x.min} menit
          </p>
        ))
      ) : (
        <p className="text-xs text-subtle">Belum ada sesi fokus.</p>
      )}
    </section>
  )
}
