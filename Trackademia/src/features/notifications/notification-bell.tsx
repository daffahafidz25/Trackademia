"use client"

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, motion, useAnimate } from "motion/react"
import { Bell, BellOff, CheckCheck, Trash2, Volume2, VolumeX, X } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { EASE } from "@/components/shared/primitives"
import { useFocusTrap } from "@/hooks/use-focus-trap"
import { useNow } from "@/hooks/use-now"
import { cn } from "@/lib/utils"
import type { Notif } from "@/features/tasks/data"
import { NOTIF_EVENT, NOTIF_ICON, notifHref, timeAgo, useNotifs } from "./notifications"

/** Topbar bell: unread badge, wiggles + rings when something new arrives, opens the notification panel. */
export function NotificationBell() {
  const n = useNotifs()
  const [open, setOpen] = useState(false)
  const [scope, animate] = useAnimate()

  useEffect(() => {
    const onNew = () => {
      if (!scope.current) return
      void animate(scope.current, { rotate: [0, -18, 15, -12, 9, -5, 0] }, { duration: 0.8, ease: "easeInOut" })
    }
    window.addEventListener(NOTIF_EVENT, onNew)
    return () => window.removeEventListener(NOTIF_EVENT, onNew)
  }, [animate, scope])

  return (
    <>
      <motion.button
        whileTap={{ scale: 0.88 }}
        onClick={() => setOpen((o) => !o)}
        aria-label={n.unread ? `Notifikasi, ${n.unread} belum dibaca` : "Notifikasi"}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={cn("relative grid size-10 place-items-center rounded-pill border border-line text-strong transition-colors hover:bg-brand-soft", open && "border-brand/50 bg-brand-soft")}
      >
        <span ref={scope} className="inline-flex origin-top">
          <Bell className="size-[18px]" />
        </span>
        <AnimatePresence>
          {n.unread > 0 && (
            <motion.span
              key="badge"
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              transition={{ type: "spring", stiffness: 500, damping: 22 }}
              className="num absolute -top-1 -right-1 grid h-[18px] min-w-[18px] place-items-center rounded-pill bg-mk-rose px-1 text-[10px] font-bold text-white ring-2 ring-[var(--bg-canvas)]"
            >
              {n.unread > 9 ? "9+" : n.unread}
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>
      <NotifPanel open={open} onClose={() => setOpen(false)} />
    </>
  )
}

function NotifPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useFocusTrap(open, ref, onClose)
  if (typeof document === "undefined") return null
  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-[70] bg-[#040711]/20 backdrop-blur-[2px] md:bg-transparent md:backdrop-blur-none"
          />
          <motion.div
            key="panel"
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-label="Notifikasi"
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.28, ease: EASE }}
            style={{ transformOrigin: "top right" }}
            className="surface fixed top-[4.75rem] right-3 left-3 z-[71] flex max-h-[min(36rem,calc(100dvh-6rem))] flex-col overflow-hidden rounded-xl shadow-[var(--shadow-pop)] sm:left-auto sm:w-[400px] md:right-5"
          >
            <PanelBody onClose={onClose} />
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body
  )
}

function PanelBody({ onClose }: { onClose: () => void }) {
  const n = useNotifs()
  const router = useRouter()
  const now = useNow(30_000)?.getTime() ?? 0
  const [tab, setTab] = useState<"all" | "unread">("all")
  const list = tab === "unread" ? n.notifs.filter((x) => !x.read) : n.notifs

  const go = (x: Notif) => {
    n.readOne(x)
    onClose()
    router.push(notifHref(x))
  }

  return (
    <>
      <div className="border-b border-line p-4 pb-3">
        <div className="flex items-center gap-2">
          <h2 className="flex-1 text-base font-bold tracking-tight text-strong">
            Notifikasi
            {n.unread > 0 && <span className="num ml-2 rounded-pill bg-mk-rose/15 px-2 py-0.5 text-[11px] font-bold text-mk-rose">{n.unread} baru</span>}
          </h2>
          <motion.button
            whileTap={{ scale: 0.85 }}
            onClick={() => n.setSound(!n.sound)}
            aria-pressed={n.sound}
            aria-label={n.sound ? "Matikan suara notifikasi" : "Nyalakan suara notifikasi"}
            title={n.sound ? "Suara aktif" : "Suara mati"}
            className={cn("grid size-8 place-items-center rounded-pill transition-colors hover:bg-muted", n.sound ? "text-brand dark:text-glow" : "text-subtle")}
          >
            {n.sound ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
          </motion.button>
          <button onClick={onClose} aria-label="Tutup notifikasi" className="grid size-8 place-items-center rounded-pill text-subtle hover:bg-muted hover:text-strong">
            <X className="size-4" />
          </button>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex rounded-pill border border-line bg-[var(--bg-surface-solid)] p-0.5" role="tablist" aria-label="Saring notifikasi">
            {(
              [
                ["all", "Semua"],
                ["unread", "Belum dibaca"],
              ] as const
            ).map(([k, l]) => (
              <button
                key={k}
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={cn("relative rounded-pill px-3 py-1 text-xs font-semibold", tab === k ? "text-white" : "text-body hover:text-strong")}
              >
                {tab === k && (
                  <motion.span
                    layoutId="notif-tab"
                    className="absolute inset-0 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)]"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                )}
                <span className="relative">{l}</span>
              </button>
            ))}
          </div>
          {n.unread > 0 && (
            <button onClick={n.readAll} className="flex items-center gap-1 rounded-pill px-2 py-1 text-[11px] font-semibold text-brand hover:bg-brand-soft dark:text-glow">
              <CheckCheck className="size-3.5" /> Tandai semua dibaca
            </button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {list.length === 0 ? (
          <div className="grid place-items-center px-6 py-12 text-center">
            <motion.span initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="grid size-12 place-items-center rounded-xl bg-brand-soft text-brand dark:text-glow">
              <BellOff className="size-6" />
            </motion.span>
            <p className="mt-3 text-sm font-bold text-strong">{tab === "unread" ? "Semua sudah dibaca" : "Belum ada notifikasi"}</p>
            <p className="mt-1 text-xs text-subtle">Pengingat deadline, tugas selesai, dan sesi fokus akan muncul di sini.</p>
          </div>
        ) : (
          <ul>
            <AnimatePresence initial={false}>
              {list.slice(0, 40).map((x, i) => {
                const [Icon, tone] = NOTIF_ICON[x.kind] ?? NOTIF_ICON.added
                return (
                  <motion.li
                    key={x.id}
                    layout
                    initial={{ opacity: 0, x: 14 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.3, delay: Math.min(i, 8) * 0.03, ease: EASE }}
                    className={cn("group relative border-b border-line last:border-b-0", !x.read && "bg-brand-soft/45")}
                  >
                    <button onClick={() => go(x)} className="flex w-full items-start gap-3 px-4 py-3 pr-12 text-left transition-colors hover:bg-muted/70">
                      <span
                        className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg"
                        style={{ background: `color-mix(in oklab, var(--mk-${tone}) 15%, transparent)`, color: `var(--mk-${tone})` }}
                      >
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={cn("block text-[13px] leading-snug", x.read ? "text-body" : "font-semibold text-strong")}>{x.message}</span>
                        <span className="mt-1 block text-[11px] text-subtle">{now ? timeAgo(x.createdAt, now) : ""}</span>
                      </span>
                      {!x.read && <span aria-label="Belum dibaca" className="mt-2 size-2 shrink-0 rounded-full bg-brand shadow-[0_0_8px_var(--brand-glow)]" />}
                    </button>
                    <button
                      onClick={() => n.remove(x)}
                      aria-label="Hapus notifikasi"
                      className="absolute top-3 right-3 grid size-7 place-items-center rounded-pill text-subtle transition-opacity hover:bg-muted hover:text-mk-rose sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>

      <div className="border-t border-line p-2.5 text-center">
        <Link href="/dashboard#notifikasi" onClick={onClose} className="text-xs font-semibold text-brand hover:underline dark:text-glow">
          Buka Dashboard →
        </Link>
      </div>
    </>
  )
}
