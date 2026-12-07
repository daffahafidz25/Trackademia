"use client"

import { useCallback, useEffect, useState, type ReactNode } from "react"
import { AnimatePresence, animate, motion, useMotionValue, useMotionValueEvent, useScroll, useTransform } from "motion/react"
import {
  CalendarDays,
  FolderOpen,
  LayoutDashboard,
  ListTodo,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Sparkles,
  Timer,
  type LucideIcon,
} from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { cn } from "@/lib/utils"
import { ThemeToggle } from "@/components/shared/theme-toggle"
import { EASE, Logo, LogoMark, IntroProvider, useIntro } from "@/components/shared/primitives"
import { FocusFloating } from "@/features/focus-timer/mini-player"
import { FocusPip } from "@/features/focus-timer/pip"
import { FocusTimerProvider, useFocusTimer } from "@/features/focus-timer/timer"
import { NotificationBell } from "@/features/notifications/notification-bell"
import { NotificationsProvider } from "@/features/notifications/notifications"
import { ToastProvider, useToast } from "@/components/shared/toast"
import { CoursesProvider } from "@/components/shared/courses"
import { BackendProvider } from "@/components/shared/backend"
import { UserProvider, firstName, useUser } from "@/components/shared/user"
import { GoogleProvider } from "@/components/shared/google"
import "@/features/wrapped/wrapped-banner.css"
import { setSidebarCollapsed, useSidebarCollapsed } from "@/lib/preferences"

import { COMMAND_EVENT, GlobalSearch, openCommand } from "./global-search"

export { COMMAND_EVENT }

type NavItem = { key: string; label: string; short?: string; icon: LucideIcon; badge?: string; href?: string }
const NAV: NavItem[] = [
  { key: "dashboard", label: "Dashboard", short: "Beranda", icon: LayoutDashboard, href: "/dashboard" },
  { key: "tugas", label: "Tugas", icon: ListTodo, href: "/tugas" },
  { key: "jadwal", label: "Jadwal Kuliah", short: "Jadwal", icon: CalendarDays, href: "/jadwal" },
  { key: "my-file", label: "My File", short: "File", icon: FolderOpen, href: "/my-file" },
  { key: "focus", label: "Focus Timer", short: "Fokus", icon: Timer, href: "/focus" },
  { key: "wrapped", label: "Semester Wrapped", icon: Sparkles, href: "/wrapped" },
]

/* ───────────────────────────── App intro (short) ───────────────────────────── */
function AppIntro() {
  const { setReady } = useIntro()
  const { user } = useUser()
  const [phase, setPhase] = useState<"load" | "exit" | "done">("load")
  const p = useMotionValue(0)
  const width = useTransform(p, [0, 100], ["0%", "100%"])
  const label = useTransform(p, (v): string => (v < 45 ? "Memverifikasi sesi SSO…" : v < 85 ? "Menyinkronkan Google Drive…" : "Siap!"))

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if ("scrollRestoration" in history) history.scrollRestoration = "manual"
    window.scrollTo(0, 0)
    const c = animate(p, 100, {
      duration: reduced ? 0.2 : 1.35,
      delay: reduced ? 0 : 0.25,
      ease: [0.65, 0, 0.35, 1],
      onComplete: () => {
        setPhase("exit")
        setReady(true)
        setTimeout(() => setPhase("done"), reduced ? 30 : 900)
      },
    })
    return () => c.stop()
  }, [p, setReady])

  if (phase === "done") return null
  return (
    <motion.div
      className="fixed inset-0 z-[100] grid place-items-center bg-canvas"
      initial={false}
      animate={phase === "exit" ? { clipPath: "circle(0% at 50% 50%)" } : { clipPath: "circle(150% at 50% 50%)" }}
      transition={{ duration: 0.85, ease: [0.76, 0, 0.24, 1] }}
      role="status"
      aria-label="Menyiapkan Trackademia"
    >
      <div aria-hidden className="absolute size-[36rem] rounded-full opacity-50 blur-3xl" style={{ background: "radial-gradient(closest-side, color-mix(in oklab, var(--brand-primary) 50%, transparent), transparent)" }} />
      <motion.div className="relative flex flex-col items-center gap-5" animate={phase === "exit" ? { scale: 0.9, opacity: 0 } : {}} transition={{ duration: 0.4 }}>
        <LogoMark draw className="size-14" />
        <motion.p initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3, ease: EASE }} className="text-lg font-bold tracking-tight text-strong">
          Halo
          {/* the name fades in once the SSO account has loaded — never a placeholder name */}
          <AnimatePresence>
            {firstName(user) && (
              <motion.span key="name" initial={{ opacity: 0, filter: "blur(6px)" }} animate={{ opacity: 1, filter: "blur(0px)" }} transition={{ duration: 0.4, ease: EASE }}>
                , {firstName(user)}
              </motion.span>
            )}
          </AnimatePresence>{" "}
          <span className="font-serif font-normal italic text-brand dark:text-glow">— selamat datang{firstName(user) ? " lagi" : ""}.</span>
        </motion.p>
        <div className="w-56">
          <div className="h-[3px] overflow-hidden rounded-full bg-line">
            <motion.div style={{ width }} className="h-full rounded-full bg-[linear-gradient(90deg,#1D4ED8,#38BDF8)] shadow-[0_0_12px_rgba(56,189,248,0.8)]" />
          </div>
          <motion.p className="mt-2 text-center text-xs text-subtle">{label}</motion.p>
        </div>
      </motion.div>
    </motion.div>
  )
}

/* ───────────────────────────── Sidebar (desktop 260 ⇄ rail 72 / tablet rail 72) ───────────────────────────── */
/** Full / icon-only sidebar on desktop. The state lives on `<html data-sidebar>` (set before paint by theme-script),
 *  so all layout reacts through the `collapsed:` CSS variant; React only mirrors it for the toggle's label. */
function useSidebarCollapse() {
  // shared with Pengaturan → Tampilan through <html data-sidebar>
  const collapsed = useSidebarCollapsed()
  const toggle = useCallback(() => setSidebarCollapsed(document.documentElement.dataset.sidebar !== "collapsed"), [])
  // Ctrl/⌘ + B, like most editors
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b" && !e.shiftKey && !e.altKey) {
        e.preventDefault()
        toggle()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [toggle])
  return { collapsed, toggle }
}

function Sidebar({ active, onNav }: { active: string; onNav: (n: NavItem) => void }) {
  const { ready } = useIntro()
  const { user, logout } = useUser()
  const [hover, setHover] = useState<string | null>(null)
  const side = useSidebarCollapse()
  const timer = useFocusTimer()
  return (
    <motion.aside
      initial={{ x: -40, opacity: 0 }}
      animate={ready ? { x: 0, opacity: 1 } : {}}
      transition={{ duration: 0.8, ease: EASE, delay: 0.1 }}
      className="glass fixed top-3 bottom-3 left-3 z-40 hidden w-[72px] flex-col rounded-xl p-3 whitespace-nowrap transition-[width,padding] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] md:flex lg:w-[260px] lg:p-4 lg:collapsed:w-[72px] lg:collapsed:p-3"
      aria-label="Navigasi aplikasi"
    >
      <Link href="/" className="mb-6 flex h-10 items-center justify-center lg:justify-start lg:px-2 lg:collapsed:justify-center lg:collapsed:px-0" aria-label="Kembali ke beranda Trackademia">
        <span className="lg:hidden lg:collapsed:inline">
          <LogoMark />
        </span>
        <span className="hidden lg:inline-flex lg:collapsed:hidden">
          <Logo />
        </span>
      </Link>

      <motion.button
        whileTap={{ scale: 0.85 }}
        onClick={side.toggle}
        aria-label={side.collapsed ? "Lebarkan menu (Ctrl+B)" : "Ciutkan menu jadi ikon (Ctrl+B)"}
        aria-expanded={!side.collapsed}
        title={side.collapsed ? "Lebarkan menu (Ctrl+B)" : "Ciutkan menu (Ctrl+B)"}
        className="absolute top-[1.35rem] -right-3.5 z-10 hidden size-7 place-items-center rounded-pill border border-line bg-[var(--bg-surface-solid)] text-body shadow-[0_6px_16px_-6px_rgba(37,99,235,0.5)] transition-colors hover:border-brand/50 hover:text-brand lg:grid"
      >
        {side.collapsed ? <PanelLeftOpen className="size-3.5" /> : <PanelLeftClose className="size-3.5" />}
      </motion.button>

      <p className="mb-2 hidden px-3 text-[10px] font-bold tracking-[0.14em] text-subtle uppercase lg:block lg:collapsed:hidden">Menu</p>
      <nav className="flex flex-col gap-1" onMouseLeave={() => setHover(null)}>
        {NAV.map((n, i) => {
          const Icon = n.icon
          const isActive = n.key === active
          const isWrapped = n.key === "wrapped"
          return (
            <motion.button
              key={n.key}
              initial={{ opacity: 0, x: -12 }}
              animate={ready ? { opacity: 1, x: 0 } : {}}
              transition={{ delay: 0.25 + i * 0.05, ease: EASE }}
              onMouseEnter={() => setHover(n.key)}
              onClick={() => onNav(n)}
              whileTap={{ scale: 0.96 }}
              aria-current={isActive ? "page" : undefined}
              title={n.label}
              className={cn(
                "group relative flex h-11 items-center justify-center gap-3 rounded-md px-3 text-sm font-semibold transition-colors lg:justify-start lg:collapsed:justify-center",
                isWrapped ? "sw-nav" : isActive ? "text-white" : "text-body hover:text-strong"
              )}
            >
              {isActive && (
                <motion.span
                  layoutId="side-active"
                  className="absolute inset-0 rounded-md bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] shadow-[0_10px_24px_-10px_rgba(37,99,235,0.9)]"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                />
              )}
              {!isActive && !isWrapped && hover === n.key && (
                <motion.span layoutId="side-hover" className="absolute inset-0 rounded-md bg-brand-soft" transition={{ type: "spring", stiffness: 400, damping: 34 }} />
              )}
              <Icon className="relative size-[18px] shrink-0 transition-transform duration-300 group-hover:scale-110" />
              {n.key === "focus" && timer.running && <span aria-label="Timer berjalan" className="absolute top-2 left-[2.35rem] size-2 animate-pulse rounded-full bg-mk-emerald ring-2 ring-[var(--bg-surface-solid)] lg:left-7 lg:collapsed:left-[2.35rem]" />}
              <span className="relative hidden flex-1 text-left lg:block lg:collapsed:hidden">{isWrapped ? <>Semester <em>Wrapped</em></> : n.label}</span>
              {n.badge && (
                <span className={cn("num relative hidden rounded-pill px-1.5 text-[10px] font-bold lg:block", isActive ? "bg-white/25" : "bg-brand-soft text-brand dark:text-glow")}>{n.badge}</span>
              )}
            </motion.button>
          )
        })}
      </nav>

      {/* storage widget */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={ready ? { opacity: 1, y: 0 } : {}}
        transition={{ delay: 0.6, ease: EASE }}
        className="mt-auto hidden rounded-lg border border-line bg-[var(--bg-surface-solid)] p-4 lg:block lg:collapsed:hidden"
      >
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-strong">Google Drive</span>
          <span className="num text-subtle">1.8 / 15 GB</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
          <motion.div className="h-full rounded-full bg-[linear-gradient(90deg,#2563EB,#38BDF8)]" initial={{ width: 0 }} animate={ready ? { width: "12%" } : {}} transition={{ delay: 0.9, duration: 1.2, ease: EASE }} />
        </div>
        <p className="mt-2 text-[11px] text-subtle">Folder Academic Tracker tersinkron.</p>
      </motion.div>

      <div className="mt-auto flex flex-col gap-1 border-t border-line pt-3 lg:mt-3 lg:collapsed:mt-auto">
        <button
          onClick={() => onNav({ key: "settings", label: "Pengaturan", icon: Settings, href: "/pengaturan" })}
          title="Pengaturan"
          aria-current={active === "settings" ? "page" : undefined}
          className={cn("flex h-10 items-center justify-center gap-3 rounded-md px-3 text-sm font-semibold transition-colors lg:justify-start lg:collapsed:justify-center", active === "settings" ? "bg-brand-soft text-brand dark:text-glow" : "text-body hover:bg-brand-soft hover:text-strong")}
        >
          <Settings className="size-[18px]" />
          <span className="hidden lg:block lg:collapsed:hidden">Pengaturan</span>
        </button>
        <div className="flex items-center justify-center gap-3 rounded-md p-1.5 lg:justify-start lg:p-2 lg:collapsed:justify-center lg:collapsed:p-1.5">
          <Link href="/profil" aria-label="Profil saya" title="Profil saya" className="flex min-w-0 flex-1 items-center justify-center gap-3 rounded-md lg:justify-start lg:collapsed:justify-center">
            <span className="grid size-9 shrink-0 place-items-center rounded-pill bg-[linear-gradient(135deg,#4F46E5,#38BDF8)] text-xs font-bold text-white">{user.initials}</span>
            <div className="hidden min-w-0 flex-1 lg:block lg:collapsed:hidden">
              <p className="truncate text-sm font-bold text-strong">{user.name}</p>
              <p className="truncate text-[11px] text-subtle">{user.handle ? `@${user.handle}` : user.major}</p>
            </div>
          </Link>
          <button type="button" onClick={logout} aria-label="Keluar" title="Keluar" className="hidden size-8 place-items-center rounded-pill text-subtle hover:bg-muted hover:text-strong lg:grid lg:collapsed:hidden">
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </motion.aside>
  )
}

/* ───────────────────────────── Mobile floating bottom nav ───────────────────────────── */
function BottomNav({ active, onNav }: { active: string; onNav: (n: NavItem) => void }) {
  const { ready } = useIntro()
  const items = NAV.filter((n) => n.key !== "wrapped")
  return (
    <motion.nav
      initial={{ y: 100 }}
      animate={ready ? { y: 0 } : {}}
      transition={{ duration: 0.7, ease: EASE, delay: 0.3 }}
      aria-label="Navigasi aplikasi"
      className="glass fixed inset-x-3 bottom-3 z-50 flex justify-between rounded-pill p-1.5 md:hidden"
    >
      {items.map((n) => {
        const Icon = n.icon
        const isActive = n.key === active
        return (
          <motion.button key={n.key} whileTap={{ scale: 0.88 }} onClick={() => onNav(n)} aria-label={n.label} aria-current={isActive ? "page" : undefined} className={cn("relative flex h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-pill text-[10px] font-semibold", isActive ? "text-white" : "text-body")}>
            {isActive && <motion.span layoutId="bottom-active" className="absolute inset-0 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)]" />}
            <Icon className="relative size-[18px]" />
            <span className="relative">{n.short ?? n.label}</span>
          </motion.button>
        )
      })}
    </motion.nav>
  )
}

/* ───────────────────────────── Topbar ───────────────────────────── */
export function Topbar({ crumbs, search = "Cari file, matkul…" }: { crumbs: string[]; search?: string }) {
  const { ready } = useIntro()
  const { scrollY } = useScroll()
  const [hidden, setHidden] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  useMotionValueEvent(scrollY, "change", (y) => {
    const d = y - (scrollY.getPrevious() ?? 0)
    setScrolled(y > 12)
    if (y < 100) setHidden(false)
    else if (d > 6) setHidden(true)
    else if (d < -6) setHidden(false)
  })

  return (
    <motion.header
      initial={{ y: -80, opacity: 0 }}
      animate={ready ? { y: hidden ? -110 : 0, opacity: 1 } : {}}
      transition={{ duration: hidden ? 0.4 : 0.6, ease: EASE }}
      className="sticky top-3 z-30 mb-6"
    >
      <div className={cn("flex h-14 items-center gap-3 rounded-pill pr-2 pl-4 transition-[background-color,box-shadow,border-color] duration-500", scrolled ? "glass" : "border border-transparent")}>
        <span className="md:hidden">
          <LogoMark className="size-7" />
        </span>
        <ol className="hidden min-w-0 items-center gap-2 text-sm sm:flex" aria-label="Breadcrumb">
          {crumbs.map((c, i) => (
            <li key={c} className="flex min-w-0 items-center gap-2">
              {i > 0 && <span className="text-subtle">/</span>}
              <span className={cn("truncate", i === crumbs.length - 1 ? "font-bold text-strong" : "text-subtle")}>{c}</span>
            </li>
          ))}
        </ol>
        <div className="ml-auto flex items-center gap-2">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={openCommand}
            className="flex h-10 items-center gap-2.5 rounded-pill border border-line bg-[var(--bg-surface-solid)] pr-2 pl-3.5 text-sm text-subtle transition-colors hover:border-brand/40 sm:w-72"
            aria-label={`${search.replace("…", "")} (Ctrl+K)`}
          >
            <Search className="size-4" />
            <span className="hidden flex-1 text-left sm:block">{search}</span>
            <kbd className="num hidden rounded-[6px] border border-line bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-body sm:block">Ctrl K</kbd>
          </motion.button>
          <NotificationBell />
          <Link href="/pengaturan" aria-label="Pengaturan" className="grid size-10 place-items-center rounded-pill border border-line text-strong transition-transform hover:bg-brand-soft active:scale-90 md:hidden">
            <Settings className="size-[18px]" />
          </Link>
          <ThemeToggle />
        </div>
      </div>
    </motion.header>
  )
}

/* ───────────────────────────── Shell ───────────────────────────── */
function ShellInner({ children }: { children: ReactNode }) {
  const toast = useToast()
  const { ready } = useIntro()
  const router = useRouter()
  const pathname = usePathname()
  const active = NAV.find((n) => n.href && pathname.startsWith(n.href))?.key ?? (pathname.startsWith("/pengaturan") ? "settings" : "")
  // on phones the floating mini-player sits just above the bottom nav — leave room so the last content can scroll clear of it
  const timer = useFocusTimer()
  const miniOnScreen = timer.active && !timer.hidden && !timer.panel && !pathname.startsWith("/focus")
  // shell persists across routes, so reset scroll ourselves when the page changes
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" })
  }, [pathname])
  const onNav = (n: NavItem) => {
    if (n.key === active) return
    if (n.href) {
      router.push(n.href)
      return
    }
    toast({ tone: "info", title: `${n.label} sedang dibangun`, desc: "Halaman ini belum tersedia. Mini-player timer tetap jalan di semua halaman." })
  }
  return (
    <>
      <div hidden={active === "wrapped"}><AppIntro /></div>
      <FocusPip />
      <GlobalSearch />
      {active === "wrapped" ? children : (
        <>
          <Sidebar active={active} onNav={onNav} />
          <BottomNav active={active} onNav={onNav} />
          {ready && <FocusFloating />}
          {/* ambient background */}
          <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
            <div className="absolute -top-40 right-[-10%] size-[42rem] animate-aurora rounded-full opacity-40 blur-3xl" style={{ background: "radial-gradient(closest-side, color-mix(in oklab, var(--brand-primary) 40%, transparent), transparent)" }} />
            <div className="absolute bottom-[-20%] left-[10%] size-[36rem] animate-aurora rounded-full opacity-30 blur-3xl [animation-delay:-8s]" style={{ background: "radial-gradient(closest-side, color-mix(in oklab, var(--brand-glow) 35%, transparent), transparent)" }} />
          </div>
          <div className={cn("min-h-screen overflow-x-clip px-3 transition-[padding] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] md:pr-5 md:pb-10 md:pl-[96px] lg:pl-[284px] lg:collapsed:pl-[96px]", miniOnScreen ? "pb-48" : "pb-28")} >{children}</div>
        </>
      )}
    </>
  )
}

/** Persistent shell for all signed-in routes — mounted once in `app/(app)/layout.tsx`. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <IntroProvider>
      <ToastProvider>
        <BackendProvider>
          <UserProvider>
            <GoogleProvider>
              <CoursesProvider>
                <NotificationsProvider>
                  <FocusTimerProvider>
                    <ShellInner>{children}</ShellInner>
                  </FocusTimerProvider>
                </NotificationsProvider>
              </CoursesProvider>
            </GoogleProvider>
          </UserProvider>
        </BackendProvider>
      </ToastProvider>
    </IntroProvider>
  )
}
