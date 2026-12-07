"use client"

import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { AlertTriangle, CheckCircle2, CloudOff, Link2 } from "lucide-react"
import { usePathname } from "next/navigation"
import { useBackend } from "@/components/shared/backend"
import { syncedAgo, useGoogle } from "@/components/shared/google"
import { EASE } from "@/components/shared/primitives"
import { api } from "@/lib/api"

type Summary = { connected: boolean; files: number; sizeKb: number; pending: number; lastSync: string | null; nearFull: boolean; freeMb: number | null }

const fmtSize = (kb: number) => (kb < 1024 ? `${kb} KB` : kb < 1024 * 1024 ? `${(kb / 1024).toFixed(kb < 10 * 1024 ? 1 : 0).replace(".", ",")} MB` : `${(kb / 1024 / 1024).toFixed(1).replace(".", ",")} GB`)

/** Sidebar card: the real Google Drive state — what Trackademia keeps in Academic Tracker, never the account's whole
 *  quota (that is mostly Gmail & Photos). The quota is only used to warn when the Drive is almost full. */
export function DriveWidget({ ready }: { ready: boolean }) {
  const online = useBackend()
  const google = useGoogle()
  const pathname = usePathname()
  const connected = !!google.status?.drive.connected
  const lastSync = google.status?.drive.lastSync ?? null
  const [sum, setSum] = useState<Summary | null>(null)
  const [now, setNow] = useState(0)
  const fetchedAt = useRef(0)

  // the clock for "x mnt lalu" (never read during render — cacheComponents)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const t = setTimeout(tick, 0)
    const i = setInterval(tick, 60_000)
    return () => {
      clearTimeout(t)
      clearInterval(i)
    }
  }, [])

  // reload after connecting / syncing, and when moving between pages (uploads change the numbers) — at most every 20 s
  useEffect(() => {
    if (!online || !connected) return
    if (Date.now() - fetchedAt.current < 20_000 && sum?.lastSync === lastSync) return
    fetchedAt.current = Date.now()
    let off = false
    api<Summary>("/api/google/drive/summary")
      .then((s) => !off && setSum(s))
      .catch(() => {})
    return () => {
      off = true
    }
  }, [online, connected, lastSync, pathname, sum?.lastSync])

  // no server (demo) or Google not set up on the server: nothing true to show
  // (keeps the spacer so the account buttons stay at the bottom of the sidebar)
  if (!online || !google.status?.configured) return <div aria-hidden className="mt-auto hidden lg:block" />
  const s = connected ? sum : null

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={ready ? { opacity: 1, y: 0 } : {}}
      transition={{ delay: 0.6, ease: EASE }}
      className="mt-auto hidden rounded-lg border border-line bg-[var(--bg-surface-solid)] p-4 lg:block lg:collapsed:hidden"
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-strong">Google Drive</span>
        {connected ? (
          <span className="inline-flex items-center gap-1 font-semibold text-mk-emerald">
            <CheckCircle2 className="size-3.5" /> Terhubung
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-subtle">
            <CloudOff className="size-3.5" /> Belum terhubung
          </span>
        )}
      </div>

      {connected ? (
        <>
          <p className="num mt-2 text-[11px] text-body">
            Academic Tracker · {s ? `${s.files} file · ${fmtSize(s.sizeKb)}` : "…"}
          </p>
          <p className="mt-0.5 text-[11px] text-subtle">
            {s?.pending ? `${s.pending} file belum tersalin · ` : ""}Sinkron {now ? syncedAgo(lastSync, now) : "…"}
          </p>
          <AnimatePresence>
            {s?.nearFull && (
              <motion.p
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                role="status"
                className="mt-2 flex gap-1.5 overflow-hidden rounded-md bg-mk-amber/12 p-2 text-[11px] leading-snug text-mk-amber"
              >
                <AlertTriangle className="mt-px size-3.5 shrink-0" />
                <span>
                  Penyimpanan Google kamu hampir penuh{s.freeMb != null ? ` (sisa ${fmtSize(s.freeMb * 1024)})` : ""}. File baru mungkin gagal tersalin ke Drive.
                </span>
              </motion.p>
            )}
          </AnimatePresence>
        </>
      ) : (
        <>
          <p className="mt-2 text-[11px] leading-snug text-subtle">Salin file kuliahmu otomatis ke folder Academic Tracker di Drive.</p>
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={() => google.connect("drive", pathname)}
            className="mt-2.5 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-pill bg-brand-soft text-xs font-semibold text-brand transition-colors hover:bg-brand hover:text-white dark:text-glow"
          >
            <Link2 className="size-3.5" /> Hubungkan
          </motion.button>
        </>
      )}
    </motion.div>
  )
}
