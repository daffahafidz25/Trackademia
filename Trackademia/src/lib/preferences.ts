"use client"

import { useSyncExternalStore } from "react"
import { MOTION_KEY, SIDEBAR_KEY } from "./theme-script"

/* Small per-device preferences (localStorage) that don't belong to one feature. */

/* ── reduced motion ── */
export type MotionPref = "system" | "reduce"
const subscribeMotion = (cb: () => void) => {
  const mo = new MutationObserver(cb)
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] })
  return () => mo.disconnect()
}
/** "reduce" when the user forced minimal motion in Pengaturan (the OS setting is honoured separately). */
export function useMotionPref(): MotionPref {
  return useSyncExternalStore(
    subscribeMotion,
    () => (document.documentElement.dataset.motion === "reduce" ? "reduce" : "system"),
    () => "system"
  )
}
export function setMotionPref(p: MotionPref) {
  const d = document.documentElement
  if (p === "reduce") d.dataset.motion = "reduce"
  else delete d.dataset.motion
  try {
    if (p === "reduce") localStorage.setItem(MOTION_KEY, "reduce")
    else localStorage.removeItem(MOTION_KEY)
  } catch {}
}

/* ── defaults for a new task ── */
export type TaskDefaults = { days: number; time: string; level: 0 | 1 | 2 }
export const TASK_DEFAULTS_KEY = "trackademia-task-defaults"
export const DEFAULT_TASK_DEFAULTS: TaskDefaults = { days: 7, time: "23:59", level: 1 }
export function readTaskDefaults(): TaskDefaults {
  try {
    const v = JSON.parse(localStorage.getItem(TASK_DEFAULTS_KEY) ?? "null") as Partial<TaskDefaults> | null
    return { ...DEFAULT_TASK_DEFAULTS, ...v }
  } catch {
    return DEFAULT_TASK_DEFAULTS
  }
}
export function writeTaskDefaults(v: TaskDefaults) {
  try {
    localStorage.setItem(TASK_DEFAULTS_KEY, JSON.stringify(v))
  } catch {}
}

/* ── sidebar: full ⇄ icon rail (desktop). Lives on <html data-sidebar>, so the shell and Pengaturan stay in sync. ── */
const subscribeSidebar = (cb: () => void) => {
  const mo = new MutationObserver(cb)
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-sidebar"] })
  return () => mo.disconnect()
}
export function useSidebarCollapsed(): boolean {
  return useSyncExternalStore(
    subscribeSidebar,
    () => document.documentElement.dataset.sidebar === "collapsed",
    () => false
  )
}
export function setSidebarCollapsed(collapsed: boolean) {
  const d = document.documentElement
  if (collapsed) d.dataset.sidebar = "collapsed"
  else delete d.dataset.sidebar
  try {
    localStorage.setItem(SIDEBAR_KEY, collapsed ? "collapsed" : "expanded")
  } catch {}
}
