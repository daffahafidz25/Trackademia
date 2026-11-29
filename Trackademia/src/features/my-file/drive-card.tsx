"use client"

import { useEffect, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { ChevronRight, ExternalLink, Folder, FolderOpen, FolderPlus, HardDrive, Link2, RefreshCw, Unplug } from "lucide-react"
import { EASE } from "@/components/shared/primitives"
import { syncedAgo } from "@/components/shared/google"
import { useSemester } from "@/components/shared/user"
import { useCatalog } from "./catalog"
import { cn } from "@/lib/utils"
import { DEMO_SEMESTER, OLD_SEMESTERS, type FileItem } from "./data"

/** Real Google Drive connection (null = backend offline → demo card). */
export type DriveState = { configured: boolean; connected: boolean; email: string | null; url: string | null; lastSync: string | null } | null

/** WBS: Koneksi Google Drive API & Auto-Folder — live folder tree of the auto-created structure. */
export function DriveCard({
  files,
  subject,
  onSubject,
  onSync,
  onDisconnect,
  drive = null,
  onConnect,
}: {
  files: FileItem[]
  subject: string | "all"
  onSubject: (s: string | "all") => void
  onSync: () => void | Promise<void>
  onDisconnect: () => void
  drive?: DriveState
  onConnect?: () => void
}) {
  const [openSem, setOpenSem] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [now, setNow] = useState(0)
  const { subjects } = useCatalog()
  const live = drive !== null
  // only folders that really exist: a matkul folder is created when its first file is stored. When Drive is
  // connected, count only files that are actually in Drive (demo rows without bytes are never copied).
  const shown = live && drive.connected ? files.filter((f) => f.driveLink) : files
  const current = useSemester().label
  const semOf = (f: FileItem) => f.semester ?? (live ? current : DEMO_SEMESTER)
  // one branch per semester that actually has files (newest semester first), each with its matkul folders
  const groups = Array.from(new Set(shown.map(semOf)))
    .sort((a, b) => (parseInt(b.replace(/\D/g, "")) || 0) - (parseInt(a.replace(/\D/g, "")) || 0))
    .map((label) => {
      const inSem = shown.filter((f) => semOf(f) === label)
      return { label, count: inSem.length, folders: subjects.filter((s) => inSem.some((f) => f.subject === s.key)), inSem }
    })
  const connected = !live || drive.connected

  useEffect(() => {
    const tick = () => setNow(Date.now())
    const first = setTimeout(tick, 0)
    const id = setInterval(tick, 30_000)
    return () => {
      clearTimeout(first)
      clearInterval(id)
    }
  }, [])

  const sync = async () => {
    if (syncing) return
    setSyncing(true)
    if (live) {
      try {
        await onSync()
      } finally {
        setSyncing(false)
      }
      return
    }
    setTimeout(() => {
      setSyncing(false)
      onSync()
    }, 1400)
  }

  const statusText = syncing
    ? "Menyinkronkan…"
    : !live
      ? "Terhubung · sinkron 2 mnt lalu"
      : drive.connected
        ? `${drive.email ?? "Terhubung"} · sinkron ${now ? syncedAgo(drive.lastSync, now) : "…"}`
        : drive.configured
          ? "Belum terhubung"
          : "Belum dikonfigurasi"

  return (
    <div className="glass relative flex h-full flex-col overflow-hidden rounded-xl p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className={cn("relative grid size-11 shrink-0 place-items-center rounded-lg text-white", connected ? "bg-[linear-gradient(135deg,#1D4ED8,#38BDF8)] shadow-[0_10px_24px_-10px_rgba(37,99,235,0.9)]" : "bg-[linear-gradient(135deg,#64748b,#94a3b8)]")}>
            <HardDrive className="size-5" />
            <span className={cn("absolute -right-1 -bottom-1 size-3.5 rounded-full border-2 border-[var(--bg-canvas)]", connected ? "bg-mk-emerald" : "bg-subtle")} />
          </span>
          <div className="min-w-0">
            <p className="font-bold text-strong">Google Drive</p>
            <p className="flex min-w-0 items-center gap-1.5 text-xs text-subtle">
              <span className="relative flex size-1.5 shrink-0">
                {connected && <span className="absolute inline-flex size-full animate-ping rounded-full bg-mk-emerald opacity-70" />}
                <span className={cn("relative size-1.5 rounded-full", connected ? "bg-mk-emerald" : "bg-subtle")} />
              </span>
              <span className="truncate">{statusText}</span>
            </p>
          </div>
        </div>
        {connected ? (
          <div className="flex shrink-0 gap-1">
            {live && drive.url && (
              <a href={drive.url} target="_blank" rel="noopener noreferrer" aria-label="Buka folder Academic Tracker di Google Drive" title="Buka di Google Drive" className="grid size-9 place-items-center rounded-pill border border-line text-strong hover:bg-brand-soft">
                <ExternalLink className="size-4" />
              </a>
            )}
            <motion.button whileTap={{ scale: 0.88 }} onClick={sync} aria-label="Sinkron ulang" title="Sinkron ulang" className="grid size-9 place-items-center rounded-pill border border-line text-strong hover:bg-brand-soft">
              <motion.span animate={syncing ? { rotate: 360 } : { rotate: 0 }} transition={syncing ? { repeat: Infinity, duration: 0.8, ease: "linear" } : { duration: 0.3 }} className="inline-flex">
                <RefreshCw className="size-4" />
              </motion.span>
            </motion.button>
            <motion.button whileTap={{ scale: 0.88 }} onClick={onDisconnect} aria-label="Putuskan Google Drive" title="Putuskan koneksi" className="grid size-9 place-items-center rounded-pill border border-line text-subtle hover:bg-mk-rose/10 hover:text-mk-rose">
              <Unplug className="size-4" />
            </motion.button>
          </div>
        ) : (
          <motion.button
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.95 }}
            onClick={onConnect}
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] px-3.5 text-xs font-semibold text-white shadow-[0_10px_22px_-10px_rgba(37,99,235,0.9)]"
          >
            <Link2 className="size-3.5" /> Hubungkan
          </motion.button>
        )}
      </div>

      {!connected && (
        <p className="mt-4 rounded-lg border border-dashed border-brand/30 bg-brand-soft/40 p-3 text-xs leading-relaxed text-body">
          Hubungkan Google Drive dan Trackademia membuat folder <b className="text-strong">Academic Tracker</b> di Drive-mu, lalu menyalin setiap file yang kamu upload ke folder matkulnya. Trackademia hanya bisa mengakses file yang ia buat sendiri.
        </p>
      )}

      <p className="mt-5 mb-2 text-[10px] font-bold tracking-[0.14em] text-subtle uppercase">{!connected ? "Folder yang akan dibuat" : live ? "Folder di Google Drive" : "Struktur folder otomatis"}</p>
      <div className={cn("surface flex-1 rounded-lg p-2 text-[13px] transition-opacity", !connected && "opacity-60")} role="tree" aria-label="Folder Academic Tracker">
        <div className="flex items-center gap-2 px-2 py-1.5 font-semibold text-strong">
          <FolderOpen className="size-4 text-brand dark:text-glow" /> Academic Tracker
        </div>
        {groups.length === 0 && (
          <div className="flex items-start gap-2.5 px-2 py-3 text-xs leading-relaxed text-subtle">
            <FolderPlus className="mt-0.5 size-4 shrink-0 text-brand dark:text-glow" />
            <span>Belum ada folder matkul. Upload file pertamamu — folder {live ? current : DEMO_SEMESTER} dan matkulnya dibuat otomatis.</span>
          </div>
        )}
        {groups.map((g) => (
          <div key={g.label}>
            <div className="flex items-center gap-2 py-1.5 pr-2 pl-6 font-semibold text-strong">
              <FolderOpen className="size-4 text-brand dark:text-glow" /> {g.label}
              <span className="num ml-auto text-[11px] font-normal text-subtle">{g.count}</span>
            </div>
            <motion.ul initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05, delayChildren: 0.2 } } }} className="relative ml-[1.35rem] border-l border-line pl-1.5">
              {g.folders.map((s) => {
                const k = s.key
                const count = g.inSem.filter((f) => f.subject === k).length
                const active = subject === k
                return (
                  <motion.li key={k} variants={{ hidden: { opacity: 0, x: -10 }, show: { opacity: 1, x: 0, transition: { ease: EASE } } }} role="treeitem" aria-selected={active}>
                    <button onClick={() => onSubject(active ? "all" : k)} className={cn("group relative flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors", active ? "text-strong" : "text-body hover:text-strong")}>
                      {active && <motion.span layoutId={`tree-active-${g.label}`} className="absolute inset-0 rounded-md" style={{ background: `color-mix(in oklab, ${s.color} 14%, transparent)` }} transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                      <Folder className="relative size-4 shrink-0 transition-transform group-hover:scale-110" style={{ color: s.color }} fill={active ? `color-mix(in oklab, ${s.color} 30%, transparent)` : "none"} />
                      <span className={cn("relative flex-1 truncate", active && "font-semibold")}>{s.name}</span>
                      <span className="num relative text-[11px] text-subtle">{count}</span>
                    </button>
                  </motion.li>
                )
              })}
            </motion.ul>
          </div>
        ))}
        {!live && OLD_SEMESTERS.map((sem) => {
          const open = openSem === sem.name
          return (
            <div key={sem.name}>
              <button onClick={() => setOpenSem(open ? null : sem.name)} aria-expanded={open} className="flex w-full items-center gap-2 rounded-md py-1.5 pr-2 pl-6 text-left text-body hover:text-strong">
                <motion.span animate={{ rotate: open ? 90 : 0 }} className="-ml-4 inline-flex">
                  <ChevronRight className="size-3.5" />
                </motion.span>
                <Folder className="size-4 text-subtle" /> {sem.name}
                <span className="num ml-auto text-[11px] text-subtle">{sem.count}</span>
              </button>
              <AnimatePresence initial={false}>
                {open && (
                  <motion.ul initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: EASE }} className="ml-[1.35rem] overflow-hidden border-l border-line pl-1.5">
                    {sem.subjects.map((n) => (
                      <li key={n} className="flex items-center gap-2 px-2 py-1.5 text-subtle">
                        <Folder className="size-4" /> {n}
                      </li>
                    ))}
                  </motion.ul>
                )}
              </AnimatePresence>
            </div>
          )
        })}
      </div>
    </div>
  )
}
