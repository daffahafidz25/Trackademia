"use client"

import { AnimatePresence, motion } from "motion/react"
import { Moon, Sun } from "lucide-react"
import { useTheme } from "@/components/shared/theme-provider"
import { cn } from "@/lib/utils"
import { EASE } from "./primitives"

/** Animated dark/light switch — used by the landing navbar and the app topbar. */
export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggle } = useTheme()
  const dark = theme === "dark"
  return (
    <motion.button
      type="button"
      aria-label={dark ? "Ganti ke mode terang" : "Ganti ke mode gelap"}
      onClick={(e) => toggle({ x: e.clientX, y: e.clientY })}
      whileTap={{ scale: 0.86, rotate: -15 }}
      whileHover={{ scale: 1.06 }}
      className={cn(
        "relative grid size-10 place-items-center overflow-hidden rounded-pill border border-line text-strong transition-colors hover:bg-brand-soft",
        className
      )}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={theme}
          initial={{ y: 18, opacity: 0, rotate: -90 }}
          animate={{ y: 0, opacity: 1, rotate: 0 }}
          exit={{ y: -18, opacity: 0, rotate: 90 }}
          transition={{ duration: 0.35, ease: EASE }}
          suppressHydrationWarning
        >
          {dark ? <Moon className="size-[18px]" /> : <Sun className="size-[18px]" />}
        </motion.span>
      </AnimatePresence>
    </motion.button>
  )
}
