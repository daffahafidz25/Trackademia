"use client"

import type { ComponentProps, ReactNode } from "react"
import { motion } from "motion/react"
import { cn } from "@/lib/utils"
import { EASE, useIntro } from "./primitives"

/**
 * Compact page header (Jadwal, My File): eyebrow + title with serif accent + one-line subtitle on the left,
 * actions on the right. Replaces the old tall hero banner so the content starts higher.
 */
export function PageHeader({ eyebrow, title, accent, subtitle, actions }: { eyebrow: string; title: string; accent?: string; subtitle?: ReactNode; actions?: ReactNode }) {
  const { ready } = useIntro()
  const enter = (d: number) => ({
    initial: { opacity: 0, y: 14, filter: "blur(6px)" },
    animate: ready ? { opacity: 1, y: 0, filter: "blur(0px)" } : {},
    transition: { duration: 0.7, delay: d, ease: EASE },
  })
  return (
    // relative z-20: keeps header popups (e.g. "kelas berikutnya") above the cards that follow
    <header className="relative z-20 mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <motion.p {...enter(0.1)} className="text-[11px] font-bold tracking-[0.12em] text-brand uppercase dark:text-glow">
          {eyebrow}
        </motion.p>
        <motion.h1 {...enter(0.18)} className="mt-1 text-[1.75rem] leading-tight font-extrabold tracking-[-0.035em] text-strong sm:text-[2rem]">
          {title}
          {accent && <span className="ml-2 font-serif text-[0.9em] font-normal tracking-normal italic text-gradient">{accent}</span>}
        </motion.h1>
        {subtitle && (
          <motion.p {...enter(0.26)} className="mt-1 truncate text-sm text-body">
            {subtitle}
          </motion.p>
        )}
      </div>
      {actions && (
        // no blur/filter here: a filter on an ancestor would disable backdrop-filter inside header popups
        <motion.div initial={{ opacity: 0, y: 14 }} animate={ready ? { opacity: 1, y: 0 } : {}} transition={{ duration: 0.7, delay: 0.32, ease: EASE }} className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
          {actions}
        </motion.div>
      )}
    </header>
  )
}

const BTN = "flex h-10 shrink-0 items-center gap-2 rounded-pill px-4 text-sm font-semibold whitespace-nowrap"

/** Primary gradient action (shine sweep), sized for the compact header. */
export function HeaderPrimary({ className, children, ...rest }: Omit<ComponentProps<typeof motion.button>, "children"> & { children: ReactNode }) {
  return (
    <motion.button
      whileHover={{ scale: 1.04 }}
      whileTap={{ scale: 0.95 }}
      className={cn(
        BTN,
        "group relative overflow-hidden bg-[linear-gradient(135deg,#1D4ED8_0%,#2563EB_45%,#38BDF8_120%)] text-white shadow-[0_1px_0_0_rgba(255,255,255,0.35)_inset,0_10px_24px_-10px_rgba(37,99,235,0.85)] disabled:opacity-50",
        className
      )}
      {...rest}
    >
      <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 animate-shine bg-gradient-to-r from-transparent via-white/40 to-transparent" />
      {children}
    </motion.button>
  )
}

/** Secondary outline action for the compact header. */
export function HeaderSecondary({ className, children, ...rest }: Omit<ComponentProps<typeof motion.button>, "children"> & { children: ReactNode }) {
  return (
    <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.95 }} className={cn(BTN, "border border-line bg-[var(--bg-surface-solid)] text-strong transition-colors hover:border-brand/40", className)} {...rest}>
      {children}
    </motion.button>
  )
}
