"use client"

import { useEffect, useRef, type RefObject } from "react"

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

/** Focus trap for modals/drawers (Design Brief §4 a11y): Tab cycles inside, Esc closes, focus is restored. */
export function useFocusTrap(active: boolean, ref: RefObject<HTMLElement | null>, onClose: () => void) {
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })

  useEffect(() => {
    if (!active) return
    const prev = document.activeElement as HTMLElement | null
    const focusables = () =>
      Array.from(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter((el) => el.offsetParent !== null)

    const t = setTimeout(() => {
      const auto = ref.current?.querySelector<HTMLElement>("[data-autofocus]")
      ;(auto ?? focusables()[0])?.focus()
    }, 60)

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // an inner control (e.g. inline add form) already handled Esc — don't also close the dialog
        if (e.defaultPrevented) return
        e.preventDefault()
        closeRef.current()
        return
      }
      if (e.key !== "Tab") return
      const els = focusables()
      if (!els.length) return
      const first = els[0]
      const last = els[els.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener("keydown", onKey)
    const overflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = "hidden"
    return () => {
      clearTimeout(t)
      document.removeEventListener("keydown", onKey)
      document.documentElement.style.overflow = overflow
      prev?.focus?.()
    }
  }, [active, ref])
}
