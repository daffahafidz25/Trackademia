"use client"

import { useCallback, useSyncExternalStore } from "react"
import { flushSync } from "react-dom"

import { THEME_KEY } from "@/lib/theme-script"

export type Theme = "light" | "dark"
/** what the user picked in Pengaturan: a fixed theme, or follow the OS */
export type ThemePref = Theme | "system"

function subscribe(cb: () => void) {
  const mo = new MutationObserver(cb)
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
  return () => mo.disconnect()
}
const getSnapshot = (): Theme =>
  document.documentElement.classList.contains("dark") ? "dark" : "light"
const getServerSnapshot = (): Theme => "dark"

function apply(theme: Theme, store = true) {
  const d = document.documentElement
  d.classList.toggle("dark", theme === "dark")
  d.style.colorScheme = theme
  if (store)
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {}
}

export function readThemePref(): ThemePref {
  try {
    const t = localStorage.getItem(THEME_KEY)
    return t === "light" || t === "dark" ? t : "system"
  } catch {
    return "system"
  }
}

/** "system" forgets the stored choice; theme-script's listener then keeps following the OS. */
export function setThemePref(pref: ThemePref) {
  if (pref !== "system") return apply(pref)
  try {
    localStorage.removeItem(THEME_KEY)
  } catch {}
  apply(window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark", false)
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  /** Toggle with a circular view-transition reveal from the click origin. */
  const toggle = useCallback(
    (origin?: { x: number; y: number }) => {
      const next: Theme = theme === "dark" ? "light" : "dark"
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => { ready: Promise<void> }
      }
      if (!doc.startViewTransition || reduced) {
        apply(next)
        return
      }
      const x = origin?.x ?? window.innerWidth - 40
      const y = origin?.y ?? 40
      const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
      const vt = doc.startViewTransition(() => {
        flushSync(() => apply(next))
      })
      vt.ready.then(() => {
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
          { duration: 650, easing: "cubic-bezier(.22,1,.36,1)", pseudoElement: "::view-transition-new(root)" }
        )
      })
    },
    [theme]
  )

  return { theme, toggle }
}
