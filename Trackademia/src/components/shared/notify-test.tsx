"use client"

import { useEffect, useState } from "react"
import { BellRing, Timer } from "lucide-react"
import { cn } from "@/lib/utils"
import { NOTIFY_HELP, ensureNotifyPermission, notifyPermission, showSystemNotification, type NotifyPermission } from "@/lib/system-notify"
import { useToast } from "./toast"

const LABEL: Record<NotifyPermission, [string, string]> = {
  granted: ["Diizinkan", "emerald"],
  denied: ["Diblokir", "rose"],
  default: ["Belum diizinkan", "amber"],
  unsupported: ["Tidak didukung", "rose"],
}

/**
 * Browser-notification status + test buttons. "Tes 5 detik" gives the user time to switch to another app,
 * which is exactly the case that matters for the Focus Timer.
 */
export function NotifyTest({ compact, className }: { compact?: boolean; className?: string }) {
  const toast = useToast()
  const [perm, setPerm] = useState<NotifyPermission>("default")
  const [waiting, setWaiting] = useState(false)
  useEffect(() => {
    const read = () => setPerm(notifyPermission())
    const t = setTimeout(read, 0)
    // the user may change it from the address-bar menu, then come back
    window.addEventListener("focus", read)
    return () => {
      clearTimeout(t)
      window.removeEventListener("focus", read)
    }
  }, [])

  const run = async (delay: number) => {
    const p = await ensureNotifyPermission()
    setPerm(p)
    if (p !== "granted") {
      toast({ tone: "info", title: p === "denied" ? "Notifikasi diblokir" : "Notifikasi belum diizinkan", desc: p === "unsupported" ? NOTIFY_HELP.unsupported : NOTIFY_HELP.denied })
      return
    }
    const send = () => showSystemNotification("Tes notifikasi 🔔", "Kalau ini muncul, notifikasi timer & pengingat Trackademia sudah aman.", { tag: "trackademia-test" })
    if (!delay) {
      send()
      toast({ tone: "success", title: "Notifikasi tes dikirim", desc: `Nggak muncul? ${NOTIFY_HELP.os}` })
      return
    }
    setWaiting(true)
    toast({ tone: "info", title: `Notifikasi muncul ${delay} detik lagi`, desc: "Pindah ke aplikasi atau tab lain sekarang buat ngecek." })
    setTimeout(() => {
      send()
      setWaiting(false)
    }, delay * 1000)
  }

  const [label, tone] = LABEL[perm]
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {!compact && (
        <span className="rounded-pill px-2.5 py-1 text-[11px] font-bold" style={{ color: `var(--mk-${tone})`, background: `color-mix(in oklab, var(--mk-${tone}) 14%, transparent)` }}>
          {label}
        </span>
      )}
      <button
        type="button"
        onClick={() => void run(0)}
        className="inline-flex h-8 items-center gap-1.5 rounded-pill border border-line bg-[var(--bg-surface-solid)] px-3 text-[11px] font-semibold text-strong transition-colors hover:border-brand/50 hover:bg-brand-soft"
      >
        <BellRing className="size-3.5" /> {perm === "granted" ? "Kirim tes" : "Izinkan & tes"}
      </button>
      <button
        type="button"
        disabled={waiting}
        onClick={() => void run(5)}
        className="inline-flex h-8 items-center gap-1.5 rounded-pill border border-line bg-[var(--bg-surface-solid)] px-3 text-[11px] font-semibold text-strong transition-colors hover:border-brand/50 hover:bg-brand-soft disabled:opacity-60"
      >
        <Timer className="size-3.5" /> {waiting ? "Tunggu…" : "Tes 5 detik"}
      </button>
    </div>
  )
}
