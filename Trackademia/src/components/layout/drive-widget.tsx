"use client"

import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { AlertTriangle, ExternalLink, HardDrive, Link2, RefreshCw } from "lucide-react"
import { usePathname } from "next/navigation"
import { useBackend } from "@/components/shared/backend"
import { syncedAgo, useGoogle } from "@/components/shared/google"
import { EASE } from "@/components/shared/primitives"
import { api } from "@/lib/api"
import { cn } from "@/lib/utils"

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
      className="mt-auto hidden rounded-lg border border-line bg-[var(--bg-surface-solid)] p-3.5 lg:block lg:collapsed:hidden"
    >
      <div className="flex items-center gap-3">
        <span className="relative grid size-9 shrink-0 place-items-center rounded-md bg-[linear-gradient(135deg,#1D4ED8,#38BDF8)] text-white shadow-[0_8px_18px_-10px_rgba(37,99,235,0.9)]">
          <HardDrive className="size-4" />
          <span
            aria-hidden
            className={cn("absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-[var(--bg-surface-solid)]", connected ? "bg-mk-emerald" : "bg-[var(--text-subtle)]")}
          />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm leading-tight font-semibold text-strong">Google Drive</p>
          <p className={cn("text-[11px] leading-tight", connected ? "font-semibold text-mk-emerald" : "text-subtle")}>{connected ? "Terhubung" : "Belum terhubung"}</p>
        </div>
        {connected && google.status?.drive.url && (
          <a
            href={google.status.drive.url}
            target="_blank"
            rel="noreferrer"
            aria-label="Buka folder Academic Tracker di Google Drive"
            title="Buka di Drive"
            className="grid size-7 shrink-0 place-items-center rounded-md text-subtle transition-colors hover:bg-brand-soft hover:text-brand dark:hover:text-glow"
          >
            <ExternalLink className="size-3.5" />
          </a>
        )}
      </div>

      {connected ? (
        <>
          {/* folder contents as two small stats — numbers in mono, labels in the UI font */}
          <div className="mt-3 grid grid-cols-2 gap-1.5">
            <div className="rounded-md border border-line bg-muted/50 px-2.5 py-1.5">
              <p className="num text-sm leading-tight font-bold text-strong">{s ? s.files : "–"}</p>
              <p className="text-[10px] text-subtle">file tersalin</p>
            </div>
            <div className="rounded-md border border-line bg-muted/50 px-2.5 py-1.5">
              <p className="num text-sm leading-tight font-bold text-strong">{s ? fmtSize(s.sizeKb) : "–"}</p>
              <p className="text-[10px] text-subtle">di Academic Tracker</p>
            </div>
          </div>
          <p className="mt-2 flex items-center gap-1 text-[11px] text-subtle">
            <RefreshCw className="size-3 shrink-0" />
            <span className="truncate">
              Sinkron {now ? syncedAgo(lastSync, now) : "…"}
              {s?.pending ? ` · ${s.pending} belum tersalin` : ""}
            </span>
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
          <p className="mt-3 text-[11px] leading-snug text-subtle">File kuliah otomatis tersalin ke Drive.</p>
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={() => google.connect("drive", pathname)}
            className="mt-2.5 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-pill border border-brand/30 bg-brand-soft text-xs font-semibold text-brand transition-colors hover:border-transparent hover:bg-brand hover:text-white dark:text-glow dark:hover:text-white"
          >
            <Link2 className="size-3.5" /> Hubungkan
          </motion.button>
        </>
      )}
    </motion.div>
  )
}
