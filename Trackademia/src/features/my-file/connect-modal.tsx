"use client"

import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { Check, Folder, FolderOpen, HardDrive, ShieldCheck } from "lucide-react"
import { EASE, SUBJECTS, type SubjectKey } from "@/components/shared/primitives"
import { cn } from "@/lib/utils"
import { useFocusTrap } from "@/hooks/use-focus-trap"
import { SEMESTER } from "./data"

const STEPS = [
  "Meminta izin akses Google Drive",
  "Membuat folder “Academic Tracker”",
  `Membuat subfolder “${SEMESTER}”`,
  "Membuat 8 folder mata kuliah",
  "Memindahkan lampiran tugas yang sudah ada",
]

/** WBS: Koneksi Google Drive API & Auto-Folder — animated walkthrough of what the system creates. */
export function ConnectModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState(-1)
  const running = step >= 0 && step < STEPS.length
  useFocusTrap(open, ref, () => !running && onClose())

  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => setStep(-1), 0)
    return () => clearTimeout(t)
  }, [open])

  useEffect(() => {
    if (step < 0 || step >= STEPS.length) return
    const t = setTimeout(() => setStep((s) => s + 1), step === 3 ? 1400 : 850)
    return () => clearTimeout(t)
  }, [step])

  const done = step >= STEPS.length
  const subjects = Object.keys(SUBJECTS) as SubjectKey[]

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] grid place-items-center px-3" role="dialog" aria-modal="true" aria-labelledby="connect-title">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => !running && onClose()} className="absolute inset-0 bg-[#040711]/60 backdrop-blur-sm" />
          <motion.div
            ref={ref}
            initial={{ opacity: 0, scale: 0.94, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
            className="surface relative grid w-full max-w-3xl overflow-hidden rounded-xl md:grid-cols-2"
          >
            <div className="p-6 sm:p-7">
              <span className="grid size-12 place-items-center rounded-lg bg-[linear-gradient(135deg,#1D4ED8,#38BDF8)] text-white">
                <HardDrive className="size-6" />
              </span>
              <h2 id="connect-title" className="mt-4 text-xl font-bold tracking-tight text-strong">
                Hubungkan Google Drive
              </h2>
              <p className="mt-1.5 text-sm text-body">Trackademia otomatis membuat struktur folder per semester & mata kuliah. Kamu tidak perlu merapikan apa pun.</p>
              <ol className="mt-6 space-y-3">
                {STEPS.map((s, i) => {
                  const state = step > i || done ? "done" : step === i ? "run" : "idle"
                  return (
                    <li key={s} className="flex items-center gap-3 text-sm">
                      <span className={cn("grid size-6 shrink-0 place-items-center rounded-pill border-2 transition-colors", state === "done" ? "border-mk-emerald bg-mk-emerald text-white" : state === "run" ? "border-brand" : "border-line")}>
                        {state === "done" && (
                          <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}>
                            <Check className="size-3.5" strokeWidth={3} />
                          </motion.span>
                        )}
                        {state === "run" && <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.8, ease: "linear" }} className="size-3.5 rounded-full border-2 border-brand/30 border-t-brand" />}
                      </span>
                      <span className={cn("transition-colors", state === "idle" ? "text-subtle" : "font-semibold text-strong")}>{s}</span>
                    </li>
                  )
                })}
              </ol>
              <div className="mt-7 flex gap-2">
                {step < 0 && (
                  <>
                    <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.95 }} onClick={() => setStep(0)} className="flex h-11 flex-1 items-center justify-center gap-2 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] text-sm font-semibold text-white shadow-[0_12px_28px_-10px_rgba(37,99,235,0.9)]">
                      <ShieldCheck className="size-4" /> Izinkan & hubungkan
                    </motion.button>
                    <button onClick={onClose} className="h-11 rounded-pill px-4 text-sm font-semibold text-body hover:text-strong">
                      Nanti
                    </button>
                  </>
                )}
                {done && (
                  <motion.button initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} whileTap={{ scale: 0.95 }} onClick={onDone} className="flex h-11 flex-1 items-center justify-center gap-2 rounded-pill bg-mk-emerald text-sm font-semibold text-white">
                    <Check className="size-4" strokeWidth={3} /> Selesai — buka My File
                  </motion.button>
                )}
              </div>
            </div>

            {/* live tree being built */}
            <div className="relative hidden overflow-hidden border-l border-line bg-muted/60 p-6 md:block">
              <p className="text-[11px] font-bold tracking-wider text-subtle uppercase">Google Drive kamu</p>
              <div className="mt-4 space-y-1.5 text-[13px]">
                <TreeRow show={step >= 1 || done} depth={0} label="Academic Tracker" open />
                <TreeRow show={step >= 2 || done} depth={1} label={SEMESTER} open />
                {subjects.map((k, i) => (
                  <TreeRow key={k} show={step >= 3 || done} delay={i * 0.12} depth={2} label={SUBJECTS[k].name} color={SUBJECTS[k].color} />
                ))}
              </div>
              <div aria-hidden className="pointer-events-none absolute -right-16 -bottom-16 size-56 rounded-full opacity-40 blur-3xl" style={{ background: "radial-gradient(closest-side, var(--brand-glow), transparent)" }} />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}

function TreeRow({ show, depth, label, open, color, delay = 0 }: { show: boolean; depth: number; label: string; open?: boolean; color?: string; delay?: number }) {
  const Icon = open ? FolderOpen : Folder
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0, x: -14, height: 0 }}
          animate={{ opacity: 1, x: 0, height: "auto" }}
          transition={{ delay, duration: 0.45, ease: EASE }}
          className="flex items-center gap-2 overflow-hidden"
          style={{ paddingLeft: depth * 18 }}
        >
          <Icon className="size-4 shrink-0" style={{ color: color ?? "var(--brand-primary)" }} />
          <span className={cn(depth < 2 ? "font-semibold text-strong" : "text-body")}>{label}</span>
          <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: delay + 0.3 }} className="ml-auto text-[10px] font-bold text-mk-emerald">
            baru
          </motion.span>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
