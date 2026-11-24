"use client"

import { useEffect, useState } from "react"
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from "motion/react"
import { EASE, LogoMark, useIntro } from "@/components/shared/primitives"

const WORD = "Trackademia"

/**
 * Opening sequence: logo draws itself → wordmark letters rise → mono counter 000→100
 * → twin curtains lift away and the landing page animates in.
 */
export function Preloader() {
  const { setReady } = useIntro()
  const [phase, setPhase] = useState<"loading" | "exit" | "done">("loading")
  const count = useMotionValue(0)
  const rounded = useTransform(count, (v) => String(Math.round(v)).padStart(3, "0"))
  const bar = useTransform(count, [0, 100], ["0%", "100%"])

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    // Intro always starts from the top of the page.
    if ("scrollRestoration" in history) history.scrollRestoration = "manual"
    if (!location.hash) window.scrollTo(0, 0)
    document.documentElement.style.overflow = "hidden"
    const controls = animate(count, 100, {
      duration: reduced ? 0.3 : 2.1,
      delay: reduced ? 0 : 0.35,
      ease: [0.65, 0, 0.35, 1],
      onComplete: () => {
        setPhase("exit")
        setReady(true)
        setTimeout(() => {
          setPhase("done")
          document.documentElement.style.overflow = ""
        }, reduced ? 50 : 1100)
      },
    })
    return () => {
      controls.stop()
      document.documentElement.style.overflow = ""
    }
  }, [count, setReady])

  return (
    <AnimatePresence>
      {phase !== "done" && (
        <motion.div
          key="preloader"
          className="fixed inset-0 z-[100] flex items-center justify-center"
          aria-label="Memuat Trackademia"
          role="status"
        >
          {/* two curtains */}
          <motion.div
            className="absolute inset-x-0 top-0 h-1/2 bg-canvas"
            animate={phase === "exit" ? { y: "-100%", borderBottomLeftRadius: "50% 30%", borderBottomRightRadius: "50% 30%" } : {}}
            transition={{ duration: 1, ease: [0.76, 0, 0.24, 1], delay: 0.15 }}
          />
          <motion.div
            className="absolute inset-x-0 bottom-0 h-1/2 bg-canvas"
            animate={phase === "exit" ? { y: "100%", borderTopLeftRadius: "50% 30%", borderTopRightRadius: "50% 30%" } : {}}
            transition={{ duration: 1, ease: [0.76, 0, 0.24, 1], delay: 0.15 }}
          />

          {/* ambient glow */}
          <motion.div
            aria-hidden
            className="pointer-events-none absolute size-[44rem] rounded-full opacity-60 blur-3xl"
            style={{
              background:
                "radial-gradient(circle, color-mix(in oklab, var(--brand-primary) 45%, transparent) 0%, transparent 60%)",
            }}
            initial={{ scale: 0.4, opacity: 0 }}
            animate={phase === "exit" ? { scale: 1.8, opacity: 0 } : { scale: 1, opacity: 0.55 }}
            transition={{ duration: 1.4, ease: EASE }}
          />

          <motion.div
            className="relative z-10 flex flex-col items-center gap-7"
            animate={phase === "exit" ? { scale: 0.92, opacity: 0, filter: "blur(10px)" } : {}}
            transition={{ duration: 0.5, ease: EASE }}
          >
            <LogoMark draw className="size-16 drop-shadow-[0_12px_30px_rgba(37,99,235,0.55)]" />

            <div className="flex overflow-hidden text-4xl font-extrabold tracking-[-0.04em] text-strong sm:text-6xl">
              {WORD.split("").map((ch, i) => (
                <motion.span
                  key={i}
                  className={i >= 5 ? "font-medium text-brand dark:text-glow" : ""}
                  initial={{ y: "110%", opacity: 0 }}
                  animate={{ y: "0%", opacity: 1 }}
                  transition={{ duration: 0.8, delay: 0.5 + i * 0.035, ease: EASE }}
                >
                  {ch}
                </motion.span>
              ))}
            </div>

            <motion.p
              className="text-sm text-subtle"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1, duration: 0.6 }}
            >
              Track it. <span className="font-serif text-base italic">Then chill.</span>
            </motion.p>

            <div className="flex w-56 items-center gap-3">
              <div className="relative h-[3px] flex-1 overflow-hidden rounded-full bg-line">
                <motion.div
                  className="absolute inset-y-0 left-0 rounded-full bg-[linear-gradient(90deg,#1D4ED8,#38BDF8)] shadow-[0_0_12px_rgba(56,189,248,0.8)]"
                  style={{ width: bar }}
                />
              </div>
              <motion.span className="num w-9 text-right text-xs text-subtle">{rounded}</motion.span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
