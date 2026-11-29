"use client"

import { useState } from "react"
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useScroll,
  useSpring,
} from "motion/react"
import { ArrowUpRight, Menu, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { CTAButton, EASE, Logo, useIntro } from "@/components/shared/primitives"
import { ThemeToggle } from "@/components/shared/theme-toggle"
import { ssoLoginUrl } from "@/lib/api"

const LINKS = [
  { href: "#fitur", label: "Fitur" },
  { href: "#cara-kerja", label: "Cara Kerja" },
  { href: "#wrapped", label: "Wrapped" },
  { href: "#faq", label: "FAQ" },
]

export function Navbar() {
  const { ready } = useIntro()
  const { scrollY, scrollYProgress } = useScroll()
  const [hidden, setHidden] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  const [hover, setHover] = useState<string | null>(null)
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 30, restDelta: 0.001 })

  useMotionValueEvent(scrollY, "change", (y) => {
    const prev = scrollY.getPrevious() ?? 0
    const diff = y - prev
    setScrolled(y > 24)
    if (open) return
    if (y < 120) setHidden(false)
    else if (diff > 6) setHidden(true)
    else if (diff < -6) setHidden(false)
  })

  return (
    <motion.header
      initial={{ y: -100, opacity: 0 }}
      animate={ready ? { y: hidden ? "-130%" : 0, opacity: 1 } : { y: -100, opacity: 0 }}
      transition={{ duration: hidden ? 0.45 : 0.7, ease: EASE, delay: ready && !scrolled ? 0.5 : 0 }}
      className="fixed inset-x-0 top-0 z-50 px-4 pt-4"
    >
      <nav
        aria-label="Navigasi utama"
        className={cn(
          "relative mx-auto flex h-16 max-w-6xl items-center justify-between overflow-hidden rounded-pill pr-2.5 pl-5 transition-[background-color,box-shadow,border-color] duration-500",
          scrolled ? "glass" : "border border-transparent bg-transparent"
        )}
      >
        <a href="#top" aria-label="Trackademia beranda" className="shrink-0">
          <Logo />
        </a>

        <ul className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-1 md:flex" onMouseLeave={() => setHover(null)}>
          {LINKS.map((l) => (
            <li key={l.href} className="relative">
              <a
                href={l.href}
                onMouseEnter={() => setHover(l.href)}
                className="relative z-10 block px-4 py-2 text-sm font-medium text-body transition-colors hover:text-strong"
              >
                {l.label}
              </a>
              {hover === l.href && (
                <motion.span
                  layoutId="nav-hover"
                  className="absolute inset-0 rounded-pill bg-brand-soft"
                  transition={{ type: "spring", stiffness: 380, damping: 30 }}
                />
              )}
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <a
            href={ssoLoginUrl()}
            className="hidden px-3 text-sm font-semibold text-body transition-colors hover:text-strong sm:block"
          >
            Masuk
          </a>
          <CTAButton href={ssoLoginUrl()} className="hidden sm:inline-flex">
            Mulai Gratis <ArrowUpRight className="size-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </CTAButton>
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            aria-label={open ? "Tutup menu" : "Buka menu"}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="grid size-10 place-items-center rounded-pill border border-line text-strong md:hidden"
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </motion.button>
        </div>

        {/* scroll progress */}
        <motion.span
          aria-hidden
          style={{ scaleX: progress }}
          className={cn(
            "absolute inset-x-6 bottom-0 h-px origin-left bg-[linear-gradient(90deg,transparent,var(--brand-glow),transparent)] transition-opacity",
            scrolled ? "opacity-100" : "opacity-0"
          )}
        />
      </nav>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.97, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -12, scale: 0.97, filter: "blur(6px)" }}
            transition={{ duration: 0.35, ease: EASE }}
            className="glass mx-auto mt-2 max-w-6xl rounded-xl p-3 md:hidden"
          >
            <motion.ul
              initial="hidden"
              animate="show"
              variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05, delayChildren: 0.05 } } }}
              className="flex flex-col"
            >
              {LINKS.map((l) => (
                <motion.li key={l.href} variants={{ hidden: { opacity: 0, x: -12 }, show: { opacity: 1, x: 0 } }}>
                  <a
                    href={l.href}
                    onClick={() => setOpen(false)}
                    className="flex items-center justify-between rounded-md px-4 py-3 text-base font-semibold text-strong hover:bg-brand-soft"
                  >
                    {l.label}
                    <ArrowUpRight className="size-4 text-subtle" />
                  </a>
                </motion.li>
              ))}
              <motion.li variants={{ hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }} className="mt-2">
                <CTAButton href={ssoLoginUrl()} className="w-full" onClick={() => setOpen(false)}>
                  Mulai Gratis dengan SSO UI
                </CTAButton>
              </motion.li>
            </motion.ul>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  )
}
