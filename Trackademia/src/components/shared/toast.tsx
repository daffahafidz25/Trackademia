"use client"

import { createContext, useCallback, useContext, useState, type ReactNode } from "react"
import { AnimatePresence, motion } from "motion/react"
import { CheckCircle2, Info, Link2, X, type LucideIcon } from "lucide-react"

type Tone = "success" | "info" | "sync"
type Toast = { id: number; title: string; desc?: string; tone: Tone }
const ICONS: Record<Tone, LucideIcon> = { success: CheckCircle2, info: Info, sync: Link2 }
const TONES: Record<Tone, string> = { success: "emerald", info: "cobalt", sync: "sky" }

const Ctx = createContext<(t: Omit<Toast, "id">) => void>(() => {})
export const useToast = () => useContext(Ctx)

let seq = 0
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([])
  const dismiss = useCallback((id: number) => setItems((s) => s.filter((t) => t.id !== id)), [])
  const push = useCallback(
    (t: Omit<Toast, "id">) => {
      const id = ++seq
      setItems((s) => [...s.slice(-2), { ...t, id }])
      setTimeout(() => dismiss(id), 4800)
    },
    [dismiss]
  )

  return (
    <Ctx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed top-4 right-4 left-4 z-[90] flex flex-col items-center gap-2 sm:left-auto sm:w-96 sm:items-end">
        <AnimatePresence initial={false}>
          {items.map((t) => {
            const Icon = ICONS[t.tone]
            const tone = TONES[t.tone]
            return (
              <motion.div
                key={t.id}
                layout
                initial={{ opacity: 0, y: -24, scale: 0.92, filter: "blur(8px)" }}
                animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
                exit={{ opacity: 0, x: 60, scale: 0.95, transition: { duration: 0.25 } }}
                transition={{ type: "spring", stiffness: 380, damping: 30 }}
                className="glass pointer-events-auto relative flex w-full items-start gap-3 overflow-hidden rounded-lg p-3.5 pr-10 shadow-[var(--shadow-pop)]"
              >
                <span
                  className="grid size-9 shrink-0 place-items-center rounded-md text-white"
                  style={{ background: `linear-gradient(135deg, var(--mk-${tone}), color-mix(in oklab, var(--mk-${tone}) 55%, white))` }}
                >
                  <Icon className="size-[18px]" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-strong">{t.title}</p>
                  {t.desc && <p className="mt-0.5 text-xs leading-relaxed text-body">{t.desc}</p>}
                </div>
                <button aria-label="Tutup notifikasi" onClick={() => dismiss(t.id)} className="absolute top-2.5 right-2.5 grid size-6 place-items-center rounded-pill text-subtle hover:bg-muted hover:text-strong">
                  <X className="size-3.5" />
                </button>
                <motion.span
                  aria-hidden
                  className="absolute bottom-0 left-0 h-0.5"
                  style={{ background: `var(--mk-${tone})` }}
                  initial={{ width: "100%" }}
                  animate={{ width: "0%" }}
                  transition={{ duration: 4.8, ease: "linear" }}
                />
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  )
}
