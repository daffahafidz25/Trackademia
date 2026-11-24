"use client"

import {
  createContext,
  useContext,
  useRef,
  useState,
  type ComponentProps,
  type ElementType,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react"
import { motion, useMotionTemplate, useMotionValue, useSpring, type Variants } from "motion/react"
import { cn } from "@/lib/utils"

export const EASE = [0.22, 1, 0.36, 1] as const

/* ─────────────────────────── Intro (preloader) state ─────────────────────────── */
const IntroCtx = createContext<{ ready: boolean; setReady: (v: boolean) => void }>({
  ready: true,
  setReady: () => {},
})
export function IntroProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  return <IntroCtx.Provider value={{ ready, setReady }}>{children}</IntroCtx.Provider>
}
export const useIntro = () => useContext(IntroCtx)

/* ─────────────────────────── Scroll reveal ─────────────────────────── */
type RevealProps = {
  children: ReactNode
  className?: string
  delay?: number
  y?: number
  as?: "div" | "section" | "li" | "span" | "p" | "h2" | "h3"
  once?: boolean
}
export function Reveal({ children, className, delay = 0, y = 28, as = "div", once = true }: RevealProps) {
  const M = motion[as] as typeof motion.div
  return (
    <M
      className={className}
      initial={{ opacity: 0, y, filter: "blur(8px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once, margin: "0px 0px -12% 0px" }}
      transition={{ duration: 0.9, delay, ease: EASE }}
    >
      {children}
    </M>
  )
}

export const staggerParent = (stagger = 0.08, delay = 0): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren: stagger, delayChildren: delay } },
})
export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24, filter: "blur(6px)" },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.8, ease: EASE } },
}

/** Word-by-word masked heading reveal. Wrap accent words with <em>. */
export function SplitReveal({
  text,
  className,
  accent,
  delay = 0,
  animateNow,
}: {
  text: string
  accent?: string
  className?: string
  delay?: number
  /** When provided, animates on this flag instead of on scroll. */
  animateNow?: boolean
}) {
  const words = text.split(" ")
  const accentWords = accent ? accent.split(" ") : []
  const trigger =
    animateNow === undefined
      ? { initial: "hidden", whileInView: "show", viewport: { once: true, margin: "0px 0px -10% 0px" } }
      : { initial: "hidden", animate: animateNow ? "show" : "hidden" }
  return (
    <motion.span className={cn("inline", className)} variants={staggerParent(0.06, delay)} {...trigger}>
      {words.map((w, i) => (
        <span key={i} className="inline-block overflow-hidden pb-[0.12em] align-bottom">
          <motion.span
            className="inline-block"
            variants={{
              hidden: { y: "110%", rotate: 4, opacity: 0 },
              show: { y: "0%", rotate: 0, opacity: 1, transition: { duration: 0.9, ease: EASE } },
            }}
          >
            {w}
          </motion.span>
          {" "}
        </span>
      ))}
      {accentWords.length > 0 && (
        <span className="inline-block overflow-hidden pb-[0.16em] pr-[0.08em] align-bottom">
          <motion.em
            className="text-gradient inline-block font-serif font-normal italic tracking-normal"
            variants={{
              hidden: { y: "110%", opacity: 0, filter: "blur(8px)" },
              show: {
                y: "0%",
                opacity: 1,
                filter: "blur(0px)",
                transition: { duration: 1.1, ease: EASE },
              },
            }}
          >
            {accent}
          </motion.em>
        </span>
      )}
    </motion.span>
  )
}

/* ─────────────────────────── Section heading ─────────────────────────── */
export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "glass inline-flex items-center gap-2 rounded-pill px-3.5 py-1.5 text-xs font-semibold tracking-wide text-brand uppercase dark:text-glow",
        className
      )}
    >
      <span className="relative flex size-1.5">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-glow opacity-70" />
        <span className="relative inline-flex size-1.5 rounded-full bg-brand dark:bg-glow" />
      </span>
      {children}
    </span>
  )
}

export function SectionHeading({
  eyebrow,
  title,
  accent,
  desc,
  align = "center",
  className,
}: {
  eyebrow: string
  title: string
  accent?: string
  desc?: string
  align?: "center" | "left"
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-5",
        align === "center" ? "mx-auto max-w-3xl items-center text-center" : "items-start text-left",
        className
      )}
    >
      <Reveal>
        <Eyebrow>{eyebrow}</Eyebrow>
      </Reveal>
      <h2 className="text-[clamp(2rem,4.6vw,3.5rem)] leading-[1.04] font-bold tracking-[-0.035em] text-strong">
        <SplitReveal text={title} accent={accent} />
      </h2>
      {desc && (
        <Reveal delay={0.15}>
          <p className="max-w-2xl text-base leading-relaxed text-body md:text-lg">{desc}</p>
        </Reveal>
      )}
    </div>
  )
}

/* ─────────────────────────── Logo ─────────────────────────── */
/**
 * Trackademia "Step A" symbol — an A whose left leg is a staircase (each step = a semester climbed).
 * Geometry matches trackademia-logo/kit/trackademia-symbol-color.svg.
 * `draw` animates the steps rising one by one, then the A settling in (used by the intro screens).
 */
const A_BODY = "M64 216 V40 H128 L229.61 216 H177.61 L156.83 180 H104 V216 Z M104 100 H110.64 L138.35 148 H104 Z"
const A_STEPS = [
  { x: 24, y: 176, h: 40 },
  { x: 44, y: 136, h: 80 },
]

export function LogoMark({ className, draw = false }: { className?: string; draw?: boolean }) {
  return (
    <svg viewBox="16 32 222 192" className={cn("size-8", className)} aria-hidden>
      {A_STEPS.map((s, i) => (
        <motion.rect
          key={i}
          x={s.x}
          y={s.y}
          width={20.5}
          height={s.h}
          className="fill-brand dark:fill-glow"
          initial={draw ? { scaleY: 0, opacity: 0 } : false}
          animate={draw ? { scaleY: 1, opacity: 1 } : undefined}
          transition={{ duration: 0.5, delay: 0.25 + i * 0.22, ease: EASE }}
          style={{ transformBox: "fill-box", transformOrigin: "50% 100%" }}
        />
      ))}
      <motion.path
        d={A_BODY}
        fillRule="evenodd"
        className="fill-strong"
        initial={draw ? { y: 24, opacity: 0 } : false}
        animate={draw ? { y: 0, opacity: 1 } : undefined}
        transition={{ duration: 0.8, delay: 0.7, ease: EASE }}
      />
    </svg>
  )
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("font-extrabold tracking-[-0.035em] text-strong", className)}>
      Track<span className="font-medium text-brand dark:text-glow">ademia</span>
    </span>
  )
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark className="size-7" />
      <Wordmark className="text-[1.15rem]" />
    </span>
  )
}

/* ─────────────────────────── Buttons ─────────────────────────── */
type BtnProps = {
  children: ReactNode
  variant?: "primary" | "ghost"
  size?: "md" | "lg"
  className?: string
  href?: string
  magnetic?: boolean
} & Omit<ComponentProps<"button">, "ref" | "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart">

export function CTAButton({
  children,
  variant = "primary",
  size = "md",
  className,
  href,
  magnetic = false,
  ...rest
}: BtnProps) {
  const ref = useRef<HTMLElement>(null)
  const x = useSpring(0, { stiffness: 250, damping: 18, mass: 0.4 })
  const y = useSpring(0, { stiffness: 250, damping: 18, mass: 0.4 })

  const onMove = (e: ReactMouseEvent) => {
    if (!magnetic || !ref.current) return
    const r = ref.current.getBoundingClientRect()
    x.set((e.clientX - (r.left + r.width / 2)) * 0.25)
    y.set((e.clientY - (r.top + r.height / 2)) * 0.35)
  }
  const reset = () => {
    x.set(0)
    y.set(0)
  }

  const base =
    "group relative isolate inline-flex items-center justify-center gap-2 overflow-hidden rounded-pill font-semibold whitespace-nowrap transition-[box-shadow,background-color,color] duration-300 select-none"
  const sizes = size === "lg" ? "h-13 px-7 text-[0.95rem]" : "h-10 px-5 text-sm"
  const variants =
    variant === "primary"
      ? "text-white bg-[linear-gradient(135deg,#1D4ED8_0%,#2563EB_45%,#38BDF8_120%)] shadow-[0_1px_0_0_rgba(255,255,255,0.35)_inset,0_12px_32px_-10px_rgba(37,99,235,0.7)] hover:shadow-[0_1px_0_0_rgba(255,255,255,0.45)_inset,0_18px_44px_-10px_rgba(56,189,248,0.75)]"
      : "glass text-strong hover:bg-[color-mix(in_oklab,var(--bg-surface-glass),var(--brand-primary)_8%)]"

  const Comp = (href ? motion.a : motion.button) as ElementType
  return (
    <Comp
      ref={ref}
      href={href}
      onMouseMove={onMove}
      onMouseLeave={reset}
      whileHover={{ scale: 1.03 }}
      whileTap={{ scale: 0.96 }}
      transition={{ type: "spring", stiffness: 400, damping: 22 }}
      style={{ x, y }}
      className={cn(base, sizes, variants, className)}
      {...rest}
    >
      {variant === "primary" && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 -z-10 w-1/3 animate-shine bg-gradient-to-r from-transparent via-white/40 to-transparent"
        />
      )}
      {children}
    </Comp>
  )
}

/* ─────────────────────────── Spotlight card ─────────────────────────── */
export function SpotlightCard({
  children,
  className,
  glow = true,
}: {
  children: ReactNode
  className?: string
  glow?: boolean
}) {
  const mx = useMotionValue(-400)
  const my = useMotionValue(-400)
  const bg = useMotionTemplate`radial-gradient(420px circle at ${mx}px ${my}px, color-mix(in oklab, var(--brand-glow) 18%, transparent), transparent 65%)`
  const border = useMotionTemplate`radial-gradient(260px circle at ${mx}px ${my}px, color-mix(in oklab, var(--brand-glow) 70%, transparent), transparent 70%)`
  return (
    <motion.div
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        mx.set(e.clientX - r.left)
        my.set(e.clientY - r.top)
      }}
      onMouseLeave={() => {
        mx.set(-400)
        my.set(-400)
      }}
      whileHover={{ y: -4 }}
      transition={{ type: "spring", stiffness: 300, damping: 26 }}
      className={cn("surface group/card relative isolate overflow-hidden rounded-xl", className)}
    >
      {glow && (
        <>
          <motion.div aria-hidden className="pointer-events-none absolute inset-0 -z-10" style={{ background: bg }} />
          <motion.div
            aria-hidden
            className="pointer-events-none absolute inset-0 z-20 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover/card:opacity-100"
            style={{
              background: border,
              padding: 1,
              WebkitMask: "linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)",
              mask: "linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)",
            }}
          />
        </>
      )}
      {children}
    </motion.div>
  )
}

/* ─────────────────────────── Subject chip (8 palet terkurasi) ─────────────────────────── */
export const SUBJECTS = {
  kalkulus: { name: "Kalkulus", color: "var(--mk-cobalt)" },
  basdat: { name: "Basis Data", color: "var(--mk-teal)" },
  ddp: { name: "DDP", color: "var(--mk-violet)" },
  fisika: { name: "Fisika Dasar", color: "var(--mk-amber)" },
  matdis: { name: "Matdis", color: "var(--mk-indigo)" },
  psikologi: { name: "MPKT", color: "var(--mk-rose)" },
  statistik: { name: "Statistika", color: "var(--mk-sky)" },
  english: { name: "B. Inggris", color: "var(--mk-emerald)" },
} as const
export type SubjectKey = keyof typeof SUBJECTS

export function SubjectChip({ s, className }: { s: SubjectKey; className?: string }) {
  const { name, color } = SUBJECTS[s]
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-pill px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap",
        className
      )}
      style={{
        color: `color-mix(in oklab, ${color} 72%, var(--text-strong))`,
        background: `color-mix(in oklab, ${color} 13%, transparent)`,
        boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${color} 22%, transparent)`,
      }}
    >
      <span className="size-1.5 rounded-full" style={{ background: color }} />
      {name}
    </span>
  )
}
