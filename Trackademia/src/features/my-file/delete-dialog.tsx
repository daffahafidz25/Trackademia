"use client"

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, motion } from "motion/react"
import { Check, HardDrive, Trash2 } from "lucide-react"
import { EASE } from "@/components/shared/primitives"
import { useFocusTrap } from "@/hooks/use-focus-trap"
import { cn } from "@/lib/utils"
import { useCatalog } from "./catalog"
import type { FileItem } from "./data"
import { FileIcon, prettyName } from "./file-visuals"

const SKIP_KEY = "trackademia-skip-delete-confirm"

/** "Jangan tampilkan lagi" is a per-browser convenience (not account data), so localStorage is enough. */
export function shouldSkipDeleteConfirm() {
  try {
    return localStorage.getItem(SKIP_KEY) === "1"
  } catch {
    return false
  }
}

/**
 * Confirm deleting a file from My File. Warns that the copy in Google Drive goes too (to Drive's Trash).
 * Opt-out checkbox is remembered in this browser.
 */
export function DeleteDialog({ file, driveConnected, onCancel, onConfirm }: { file: FileItem | null; driveConnected: boolean; onCancel: () => void; onConfirm: (f: FileItem) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [skip, setSkip] = useState(false)
  const [mounted, setMounted] = useState(false)
  useFocusTrap(!!file, ref, onCancel)
  const { subjectOf } = useCatalog()

  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 0)
    return () => clearTimeout(t)
  }, [])

  const confirm = () => {
    if (!file) return
    if (skip) {
      try {
        localStorage.setItem(SKIP_KEY, "1")
      } catch {}
    }
    onConfirm(file)
    setSkip(false)
  }

  const inDrive = !!file?.driveLink || (driveConnected && !!file?.hasContent)

  if (!mounted) return null
  return createPortal(
    <AnimatePresence>
      {file && (
        <div className="fixed inset-0 z-[80] grid place-items-center px-4" role="alertdialog" aria-modal="true" aria-labelledby="delete-title" aria-describedby="delete-desc">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onCancel} className="absolute inset-0 bg-[#040711]/60 backdrop-blur-sm" />
          <motion.div
            ref={ref}
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.3, ease: EASE }}
            className="surface relative w-full max-w-md overflow-hidden rounded-xl p-6 shadow-[var(--shadow-pop)]"
          >
            <div aria-hidden className="pointer-events-none absolute -top-20 -right-16 size-48 rounded-full bg-mk-rose/20 blur-3xl" />
            <motion.span
              initial={{ scale: 0.6, rotate: -12 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 420, damping: 18, delay: 0.05 }}
              className="relative grid size-12 place-items-center rounded-xl bg-mk-rose/12 text-mk-rose"
            >
              <Trash2 className="size-6" />
            </motion.span>
            <h2 id="delete-title" className="relative mt-4 text-lg font-bold tracking-tight text-strong">
              Hapus file ini?
            </h2>

            <div className="relative mt-3 flex items-center gap-3 rounded-lg border border-line bg-muted/50 p-3">
              <FileIcon ext={file.ext} className="size-9" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-strong" title={prettyName(file.name)}>
                  {prettyName(file.name)}
                </p>
                <p className="truncate text-[11px] text-subtle">
                  {subjectOf(file.subject).name} · {file.type}
                </p>
              </div>
            </div>

            <div id="delete-desc" className="relative mt-4 space-y-2 text-sm leading-relaxed text-body">
              <p>File akan dihapus dari Trackademia dan tidak bisa dikembalikan dari sini.</p>
              {inDrive && (
                <p className="flex gap-2 rounded-lg border border-mk-amber/40 bg-mk-amber/10 p-3 text-xs">
                  <HardDrive className="mt-0.5 size-4 shrink-0 text-mk-amber" />
                  <span>
                    Salinannya di <b className="text-strong">Google Drive</b> juga ikut dihapus (dipindahkan ke Sampah Drive — masih bisa dipulihkan dari sana selama 30 hari).
                  </span>
                </p>
              )}
            </div>

            <label className="relative mt-4 flex cursor-pointer items-center gap-2.5 text-xs text-body select-none">
              <input type="checkbox" checked={skip} onChange={(e) => setSkip(e.target.checked)} className="peer sr-only" />
              <span className={cn("grid size-5 shrink-0 place-items-center rounded-[6px] border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-ring", skip ? "border-brand bg-brand text-white" : "border-subtle/60 bg-[var(--bg-surface-solid)] hover:border-brand")}>
                {skip && <Check className="size-3.5" strokeWidth={3} />}
              </span>
              Saya paham, jangan tampilkan peringatan ini lagi
            </label>

            <div className="relative mt-6 flex justify-end gap-2">
              <motion.button type="button" whileTap={{ scale: 0.95 }} onClick={onCancel} data-autofocus className="h-10 rounded-pill border border-line px-5 text-sm font-semibold text-strong hover:bg-muted">
                Batal
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.95 }}
                onClick={confirm}
                className="flex h-10 items-center gap-2 rounded-pill bg-mk-rose px-5 text-sm font-semibold text-white shadow-[0_10px_24px_-10px_rgba(225,29,72,0.8)] hover:bg-[color-mix(in_oklab,var(--mk-rose),black_10%)]"
              >
                <Trash2 className="size-4" /> Hapus
              </motion.button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  )
}
