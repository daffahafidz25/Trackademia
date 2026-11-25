"use client"

import { useEffect, useRef, type ReactNode } from "react"
import { animate, motion, useInView, useMotionValue, useTransform } from "motion/react"
import type { LucideIcon } from "lucide-react"
import { EASE } from "./primitives"

/** Animated number (tabular, mono) that counts up once it scrolls into view. */
export function CountUp({ to, suffix = "", decimals = 0 }: { to: number; suffix?: string; decimals?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true })
  const mv = useMotionValue(0)
  const text = useTransform(mv, (v) => v.toFixed(decimals) + suffix)
  useEffect(() => {
    if (!inView) return
    const c = animate(mv, to, { duration: 1.3, ease: EASE })
    return () => c.stop()
  }, [inView, mv, to])
  return (
    <motion.span ref={ref} className="num">
      {text}
    </motion.span>
  )
}

/** Header of a stat card: tinted icon tile, optional live badge, big value, label. */
export function Stat({
  icon: Icon,
  label,
  tone,
  live,
  children,
}: {
  icon: LucideIcon
  label: string
  /** one of the 8 curated palette names (cobalt, sky, teal, …) */
  tone: string
  /** small pulsing badge text, e.g. "Auto-sync" */
  live?: string
  children: ReactNode
}) {
  return (
    <div className="relative z-10">
      <div className="flex items-center justify-between">
        <span className="grid size-9 place-items-center rounded-md" style={{ background: `color-mix(in oklab, var(--mk-${tone}) 14%, transparent)`, color: `var(--mk-${tone})` }}>
          <Icon className="size-[18px]" />
        </span>
        {live && (
          <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase" style={{ color: `var(--mk-${tone})` }}>
            <span className="size-1.5 animate-pulse rounded-full" style={{ background: `var(--mk-${tone})` }} /> {live}
          </span>
        )}
      </div>
      <p className="mt-4 text-3xl font-bold tracking-tight text-strong">{children}</p>
      <p className="mt-0.5 text-xs text-subtle">{label}</p>
    </div>
  )
}
