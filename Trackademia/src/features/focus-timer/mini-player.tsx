"use client"

import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { ChevronDown, GripVertical, Maximize2, Pause, Play, RotateCcw, Timer } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { labelOf, useFocusTimer } from "./timer"

export const fmtClock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`

/**
 * Persistent Floating Mini-Player (WBS: Focus Timer #3). Lives in the app shell so it survives page changes;
 * shown while a session is started/paused, hidden on the Focus Timer page itself.
 */
export function MiniPlayer() {
  const t = useFocusTimer()
  const pathname = usePathname()
  const [collapsed, setCollapsed] = useState(false)
  const constraints = useRef<HTMLDivElement>(null)
  const show = t.active && !pathname.startsWith("/focus")

  useEffect(() => {
    // start compact on phones so it doesn't cover content
    if (window.matchMedia("(max-width: 767px)").matches) {
      const id = setTimeout(() => setCollapsed(true), 0)
      return () => clearTimeout(id)
    }
  }, [])

  const pct = 1 - t.left / t.total
  const R = 17
  const C = 2 * Math.PI * R

  return (
    <div ref={constraints} className="pointer-events-none fixed inset-3 z-[60] md:inset-5">
      <AnimatePresence>
        {show && (
          <motion.div
            drag
            dragConstraints={constraints}
            dragMomentum={false}
            dragElastic={0.12}
            whileDrag={{ scale: 1.04, cursor: "grabbing" }}
            initial={{ opacity: 0, y: 40, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.9 }}
            transition={{ type: "spring", stiffness: 260, damping: 24 }}
            className="glass pointer-events-auto absolute right-0 bottom-20 rounded-xl shadow-[var(--shadow-pop)] md:bottom-0"
            aria-label="Focus timer mini-player"
            role="region"
          >
            <div className={cn("flex items-center gap-3 p-2.5 pr-3", collapsed && "pr-2.5")}>
              <span className="hidden cursor-grab text-subtle sm:block" aria-hidden>
                <GripVertical className="size-4" />
              </span>
              <div className="relative grid size-10 shrink-0 place-items-center">
                <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90" aria-hidden>
                  <circle cx="20" cy="20" r={R} fill="none" stroke="var(--border-glass)" strokeWidth="3.5" />
                  <circle
                    cx="20"
                    cy="20"
                    r={R}
                    fill="none"
                    stroke="var(--brand-glow)"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeDasharray={C}
                    strokeDashoffset={C * (1 - pct)}
                    className="transition-[stroke-dashoffset] duration-300 ease-linear"
                  />
                </svg>
                <Timer className={cn("size-4 text-brand dark:text-glow", t.running && "animate-pulse")} />
              </div>
              <div className="min-w-0">
                <p className="num text-lg leading-none font-semibold text-strong" aria-live="off">
                  {fmtClock(t.left)}
                </p>
                <AnimatePresence initial={false}>
                  {!collapsed && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                      <p className="mt-1 max-w-[10rem] truncate text-[11px] text-subtle">{t.linked ? t.linked.title : `${labelOf(t.mode, t.phase)}${t.running ? "" : " · dijeda"}`}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <div className="flex items-center gap-1">
                <motion.button
                  whileTap={{ scale: 0.85 }}
                  onClick={t.toggle}
                  aria-label={t.running ? "Jeda timer" : "Lanjutkan timer"}
                  className="grid size-9 place-items-center rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] text-white shadow-[0_8px_18px_-8px_rgba(37,99,235,0.9)]"
                >
                  {t.running ? <Pause className="size-4" /> : <Play className="size-4" />}
                </motion.button>
                {!collapsed && (
                  <>
                    <motion.button
                      whileTap={{ scale: 0.85, rotate: -120 }}
                      onClick={t.reset}
                      aria-label="Reset timer"
                      className="grid size-9 place-items-center rounded-pill text-body hover:bg-muted hover:text-strong"
                    >
                      <RotateCcw className="size-4" />
                    </motion.button>
                    <Link href="/focus" aria-label="Buka halaman Focus Timer" className="grid size-9 place-items-center rounded-pill text-body hover:bg-muted hover:text-strong">
                      <Maximize2 className="size-4" />
                    </Link>
                  </>
                )}
                <motion.button
                  whileTap={{ scale: 0.85 }}
                  onClick={() => setCollapsed((c) => !c)}
                  aria-label={collapsed ? "Perluas mini-player" : "Ciutkan mini-player"}
                  className="grid size-9 place-items-center rounded-pill text-body hover:bg-muted hover:text-strong"
                >
                  <motion.span animate={{ rotate: collapsed ? 180 : 0 }} className="inline-flex">
                    <ChevronDown className="size-4" />
                  </motion.span>
                </motion.button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
