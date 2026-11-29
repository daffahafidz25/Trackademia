"use client"

import { useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { ChevronRight, Folder, FolderOpen, HardDrive, RefreshCw, Unplug } from "lucide-react"
import { EASE, SUBJECTS, type SubjectKey } from "@/components/shared/primitives"
import { cn } from "@/lib/utils"
import { OLD_SEMESTERS, SEMESTER, type FileItem } from "./data"

/** WBS: Koneksi Google Drive API & Auto-Folder — live folder tree of the auto-created structure. */
export function DriveCard({
  files,
  subject,
  onSubject,
  onSync,
  onDisconnect,
}: {
  files: FileItem[]
  subject: SubjectKey | "all"
  onSubject: (s: SubjectKey | "all") => void
  onSync: () => void
  onDisconnect: () => void
}) {
  const [openSem, setOpenSem] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const subjects = Object.keys(SUBJECTS) as SubjectKey[]

  const sync = () => {
    if (syncing) return
    setSyncing(true)
    setTimeout(() => {
      setSyncing(false)
      onSync()
    }, 1400)
  }

  return (
    <div className="glass relative flex h-full flex-col overflow-hidden rounded-xl p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="relative grid size-11 place-items-center rounded-lg bg-[linear-gradient(135deg,#1D4ED8,#38BDF8)] text-white shadow-[0_10px_24px_-10px_rgba(37,99,235,0.9)]">
            <HardDrive className="size-5" />
            <span className="absolute -right-1 -bottom-1 size-3.5 rounded-full border-2 border-[var(--bg-canvas)] bg-mk-emerald" />
          </span>
          <div>
            <p className="font-bold text-strong">Google Drive</p>
            <p className="flex items-center gap-1.5 text-xs text-subtle">
              <span className="relative flex size-1.5">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-mk-emerald opacity-70" />
                <span className="relative size-1.5 rounded-full bg-mk-emerald" />
              </span>
              {syncing ? "Menyinkronkan…" : "Terhubung · sinkron 2 mnt lalu"}
            </p>
          </div>
        </div>
        <div className="flex gap-1">
          <motion.button whileTap={{ scale: 0.88 }} onClick={sync} aria-label="Sinkron ulang" title="Sinkron ulang" className="grid size-9 place-items-center rounded-pill border border-line text-strong hover:bg-brand-soft">
            <motion.span animate={syncing ? { rotate: 360 } : { rotate: 0 }} transition={syncing ? { repeat: Infinity, duration: 0.8, ease: "linear" } : { duration: 0.3 }} className="inline-flex">
              <RefreshCw className="size-4" />
            </motion.span>
          </motion.button>
          <motion.button whileTap={{ scale: 0.88 }} onClick={onDisconnect} aria-label="Putuskan Google Drive" title="Putuskan koneksi" className="grid size-9 place-items-center rounded-pill border border-line text-subtle hover:bg-mk-rose/10 hover:text-mk-rose">
            <Unplug className="size-4" />
          </motion.button>
        </div>
      </div>

      <p className="mt-5 mb-2 text-[10px] font-bold tracking-[0.14em] text-subtle uppercase">Struktur folder otomatis</p>
      <div className="surface flex-1 rounded-lg p-2 text-[13px]" role="tree" aria-label="Folder Academic Tracker">
        <div className="flex items-center gap-2 px-2 py-1.5 font-semibold text-strong">
          <FolderOpen className="size-4 text-brand dark:text-glow" /> Academic Tracker
        </div>
        <div className="flex items-center gap-2 py-1.5 pr-2 pl-6 font-semibold text-strong">
          <FolderOpen className="size-4 text-brand dark:text-glow" /> {SEMESTER}
          <span className="num ml-auto text-[11px] font-normal text-subtle">{files.length}</span>
        </div>
        <motion.ul initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05, delayChildren: 0.2 } } }} className="relative ml-[1.35rem] border-l border-line pl-1.5">
          {subjects.map((k) => {
            const s = SUBJECTS[k]
            const count = files.filter((f) => f.subject === k).length
            const active = subject === k
            return (
              <motion.li key={k} variants={{ hidden: { opacity: 0, x: -10 }, show: { opacity: 1, x: 0, transition: { ease: EASE } } }} role="treeitem" aria-selected={active}>
                <button onClick={() => onSubject(active ? "all" : k)} className={cn("group relative flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors", active ? "text-strong" : "text-body hover:text-strong")}>
                  {active && <motion.span layoutId="tree-active" className="absolute inset-0 rounded-md" style={{ background: `color-mix(in oklab, ${s.color} 14%, transparent)` }} transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                  <Folder className="relative size-4 shrink-0 transition-transform group-hover:scale-110" style={{ color: s.color }} fill={active ? `color-mix(in oklab, ${s.color} 30%, transparent)` : "none"} />
                  <span className={cn("relative flex-1 truncate", active && "font-semibold")}>{s.name}</span>
                  <span className="num relative text-[11px] text-subtle">{count}</span>
                </button>
              </motion.li>
            )
          })}
        </motion.ul>
        {OLD_SEMESTERS.map((sem) => {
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
