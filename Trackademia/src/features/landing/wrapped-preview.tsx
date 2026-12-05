"use client"

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { ArrowDownToLine, Check, ChevronLeft, ChevronRight, Disc3, FileStack, Pause, Play } from "lucide-react"
import Image from "next/image"
import { cn } from "@/lib/utils"

/* A landing-page replica of the real Semester Wrapped player (features/wrapped): same "record room" palette per
   chapter, album sleeve + vinyl cover, lime accent, mono kicker, serif-italic accents and the 8 chapters — with
   demo numbers. Container queries switch it between the stacked (phone) and split (desktop) layouts. */

type Palette = { room: string; light: string; paper: string; accent: string }
const PALETTES: Palette[] = [
  { room: "#18141b", light: "#493451", paper: "#bc9bff", accent: "#d5f978" },
  { room: "#101d1b", light: "#30493b", paper: "#d4ef9a", accent: "#e0f99d" },
  { room: "#21151d", light: "#63384a", paper: "#f3b9d1", accent: "#ffbcce" },
  { room: "#171b2b", light: "#31466c", paper: "#aecaff", accent: "#bad3ff" },
  { room: "#1f1625", light: "#503660", paper: "#c8acf6", accent: "#d9b8ff" },
  { room: "#102322", light: "#305446", paper: "#aadfc6", accent: "#b3efce" },
  { room: "#261a14", light: "#654633", paper: "#ffc695", accent: "#ffcf9f" },
  { room: "#18141b", light: "#493451", paper: "#bc9bff", accent: "#d5f978" },
]
export const WRAPPED_CHAPTERS = ["Pembuka", "Tugas selesai", "Peringkat matkul", "Deadline", "Ritme tugas", "Waktu fokus", "Arsip", "Kartu semester"]
const MS = 4200
const two = (n: number) => String(n).padStart(2, "0")

/* ───────────── visuals (scaled-down versions of the real ones) ───────────── */
export function AlbumCover({ className }: { className?: string }) {
  return (
    <div className={cn("relative aspect-[1.12] -rotate-[5deg]", className)}>
      <div
        aria-hidden
        className="absolute top-[4%] -right-[3%] aspect-square w-[82%] rounded-full border border-[#918c97] shadow-[8px_12px_24px_#0a061050]"
        style={{
          background:
            "radial-gradient(circle,#222028 0 2%,#b79be1 2.5% 22%,transparent 22.5%),repeating-radial-gradient(circle,transparent 0 2px,#c7bec83d 2.5px,transparent 3.5px 5px),conic-gradient(from 20deg,#131117,#55505d,#17131c 22%,#37323b 34%,#110e17 52%,#736b79 71%,#161319 83%,#3f3948,#121018)",
        }}
      >
        <motion.span
          className="absolute inset-0 rounded-full"
          animate={{ rotate: 360 }}
          transition={{ duration: 9, repeat: Infinity, ease: "linear" }}
          style={{ background: "conic-gradient(from 0deg,transparent 0 40%,#ffffff14 48%,transparent 56%)" }}
        />
      </div>
      <div className="absolute inset-y-0 right-[13%] left-0 border border-[#ddc7fa] bg-[linear-gradient(145deg,#d2b8ff,#b58af9_58%,#9672d0)] text-[#271833] shadow-[3px_6px_0_#755997,0_18px_36px_#08050c75]">
        <div className="absolute inset-x-[6%] top-[5%] flex items-center justify-between font-mono text-[clamp(7px,1.6cqw,11px)] font-bold tracking-[0.1em] uppercase">
          <span>Semester Ganjil</span>
          <Disc3 className="size-[1.3em]" />
        </div>
        <Image src="/wrapped/semester-loop.webp" alt="" width={480} height={480} className="absolute top-[8%] left-[5%] h-[84%] w-[90%] object-contain drop-shadow-[1px_9px_4px_#43284c50]" />
        <div className="absolute inset-x-[6%] bottom-[2.5%] flex items-end justify-between">
          <b className="font-serif text-[clamp(18px,4.6cqw,40px)] leading-none font-normal italic">2026</b>
          <span
            aria-hidden
            className="mb-[0.4em] h-[0.9em] w-[3em] text-[clamp(8px,1.6cqw,12px)]"
            style={{ background: "repeating-linear-gradient(90deg,currentColor 0 2px,transparent 2px 3px,currentColor 3px 4px,transparent 4px 7px)" }}
          />
        </div>
      </div>
    </div>
  )
}

export function TicketCard({ className }: { className?: string }) {
  return (
    <div className={cn("relative rotate-3 bg-[#d2f29b] px-[7%] pt-[7%] pb-[5%] text-[#241e29] shadow-[-10px_11px_0_#75976d]", className)}>
      <div className="flex items-center justify-between border-b border-[#263e2d69] pb-2 font-mono text-[clamp(8px,1.5cqw,12px)] font-semibold">
        Rekap tugas <Check className="size-[1.6em]" />
      </div>
      <strong className="mt-1 block text-[clamp(44px,11cqw,110px)] leading-none font-extrabold tracking-[-0.09em]">128</strong>
      <p className="mb-3 font-serif text-[clamp(18px,3.6cqw,32px)] leading-none italic">Tugas selesai</p>
      <div className="flex items-center justify-between gap-2 border-t-2 border-dashed border-[#263e2d69] pt-2 font-mono text-[clamp(7px,1.4cqw,11px)] font-semibold">
        <span>1 Agu – 31 Des 2026</span>
        <span aria-hidden className="h-[1.2em] w-[4em]" style={{ background: "repeating-linear-gradient(90deg,currentColor 0 2px,transparent 2px 3px,currentColor 3px 4px,transparent 4px 7px)" }} />
      </div>
    </div>
  )
}

export function RecapCard({ className }: { className?: string }) {
  return (
    <div className={cn("relative rotate-2 bg-[#bc9bff] p-[7%] text-[#241a33] shadow-[7px_9px_0_#65537d]", className)}>
      <div className="flex items-center gap-2 border-b border-[#31223665] pb-2 text-[clamp(10px,1.8cqw,14px)] font-extrabold">
        <Disc3 className="size-[1.6em]" /> Semester Wrapped
      </div>
      <p className="mt-3 font-mono text-[clamp(7px,1.4cqw,11px)]">Ganjil · 1 Agu – 31 Des 2026</p>
      <strong className="mt-1 block font-serif text-[clamp(24px,5.4cqw,52px)] leading-[0.99] font-normal tracking-[-0.045em] italic">The Deadline Slayer</strong>
      <dl className="mt-3">
        {[
          ["Tugas selesai", "128"],
          ["Tepat waktu", "94%"],
          ["Waktu fokus", "186 j"],
          ["File diarsipkan", "216"],
        ].map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-4 border-t border-[#31223645] py-1">
            <dt className="text-[clamp(9px,1.5cqw,12px)]">{k}</dt>
            <dd className="text-[clamp(10px,1.8cqw,15px)] font-bold">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function Panel({ title, unit, paper, children }: { title: string; unit: string; paper: string; children: ReactNode }) {
  return (
    <div className="w-full max-w-[400px] rounded-[3px] border border-white/15 p-[5%] text-[#241e29]" style={{ background: paper, boxShadow: `9px 10px 0 color-mix(in srgb, ${paper} 24%, #191320)` }}>
      <div className="flex items-center justify-between gap-2 border-b border-[#29212b59] pb-2.5">
        <b className="text-[clamp(13px,2.2cqw,20px)] tracking-[-0.05em]">{title}</b>
        <span className="font-mono text-[clamp(8px,1.4cqw,11px)]">{unit}</span>
      </div>
      {children}
    </div>
  )
}

function Ranks({ rows }: { rows: [string, number, string][] }) {
  const max = rows[0][1]
  return (
    <ol className="mt-1">
      {rows.map(([label, v, f], i) => (
        <li key={label} className="grid grid-cols-[20px_minmax(0,1fr)] gap-2 border-b border-[#29212b28] py-[clamp(6px,1.4cqw,12px)] last:border-b-0">
          <span className="font-mono text-[clamp(8px,1.4cqw,11px)]">{two(i + 1)}</span>
          <div>
            <div className="flex items-baseline justify-between gap-2 text-[clamp(10px,1.7cqw,14px)]">
              <b>{label}</b>
              <span className="font-mono text-[clamp(8px,1.4cqw,11px)]">{f}</span>
            </div>
            <div className="mt-1.5 h-[5px] bg-[#30223420]">
              <motion.i
                className="block h-full origin-left bg-[#48334d]"
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.9, delay: 0.1 + i * 0.07, ease: [0.2, 0.7, 0.1, 1] }}
                style={{ width: `${(v / max) * 100}%` }}
              />
            </div>
          </div>
        </li>
      ))}
    </ol>
  )
}

function Clock() {
  return (
    <div
      className="grid aspect-square w-[min(82%,260px)] place-items-center rounded-full p-[4%]"
      style={{ background: "repeating-conic-gradient(from -.4deg,#bebee4 0 .8deg,transparent .8deg 6deg)" }}
    >
      <motion.div
        className="size-full rounded-full p-[6%]"
        initial={{ "--r": "0%" } as never}
        animate={{ "--r": "94%" } as never}
        transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
        style={{ background: "conic-gradient(from 0deg,#bdceff var(--r),#57627d var(--r))" } as CSSProperties}
      >
        <div className="flex size-full flex-col items-center justify-center rounded-full bg-[#22293f] p-[12%] text-center text-[#d2d9f7]">
          <span className="font-mono text-[clamp(7px,1.4cqw,11px)]">Rata-rata selesai</span>
          <b className="my-1 text-[clamp(18px,4cqw,38px)] leading-none tracking-[-0.06em] text-white">19 jam</b>
          <small className="font-mono text-[clamp(7px,1.4cqw,11px)]">sebelum deadline</small>
        </div>
      </motion.div>
    </div>
  )
}

function Week() {
  const counts = [14, 18, 16, 27, 21, 9, 6]
  const peak = Math.max(...counts)
  return (
    <div className="grid grid-cols-7 gap-1.5 pt-6">
      {counts.map((c, i) => (
        <div key={i} className="grid gap-1.5 text-center">
          <div className="flex h-[clamp(70px,16cqw,140px)] items-end border-b border-[#382c3b5c]">
            <motion.span
              className={cn("relative block w-full origin-bottom", c === peak ? "bg-[#3c2a52]" : "bg-[#77638c]")}
              style={{ height: `${(c / peak) * 78}%` }}
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
              transition={{ duration: 0.7, delay: i * 0.05, ease: [0.22, 1, 0.36, 1] }}
            >
              <b className="absolute -top-[1.6em] inset-x-0 font-mono text-[clamp(8px,1.4cqw,11px)]">{c}</b>
            </motion.span>
          </div>
          <small className="font-mono text-[clamp(8px,1.4cqw,11px)]">{["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"][i]}</small>
        </div>
      ))}
    </div>
  )
}

function Folder() {
  return (
    <div className="relative aspect-[1.32] w-[min(88%,330px)] -rotate-[4deg]">
      <div className="absolute inset-[0_10%_10%] -rotate-[4deg] rounded-[5px] bg-[#e9bf94]" />
      <div className="absolute inset-[6%_4%_8%] rotate-3 rounded-[5px] bg-[#f9efdb] shadow-[0_0_3px_#0003]" />
      <div className="absolute inset-[14%_0_0] flex flex-col justify-between rounded-[0_12px_12px_12px] bg-[linear-gradient(120deg,#ffcd98,#e9a670)] p-[8%] text-[#4b3024] shadow-[3px_8px_0_#85563f] before:absolute before:bottom-[99%] before:left-0 before:h-[9%] before:w-[38%] before:rounded-[10px_14px_0_0] before:bg-[#ffcd98] before:content-['']">
        <FileStack className="size-[clamp(20px,4.5cqw,40px)]" strokeWidth={1.5} />
        <b className="text-[clamp(22px,5cqw,52px)] tracking-[-0.07em]">My File</b>
        <div className="grid gap-0.5 border-t border-[#49322555] pt-1.5 font-mono text-[clamp(8px,1.4cqw,12px)]">
          <span className="flex justify-between">
            Upload langsung <strong>148</strong>
          </span>
          <span className="flex justify-between">
            Lampiran tugas <strong>68</strong>
          </span>
        </div>
      </div>
    </div>
  )
}

/* ───────────── chapters ───────────── */
type Chapter = { title: ReactNode; desc: ReactNode; art: (p: Palette) => ReactNode; cover?: boolean }
const CHAPTERS: Chapter[] = [
  {
    cover: true,
    title: (
      <>
        Semester <em>Wrapped.</em>
      </>
    ),
    desc: "Dari tugas yang kamu tuntaskan sampai jam paling produktifmu. Ini cerita satu semestermu.",
    art: () => <AlbumCover className="w-[min(100%,330px)]" />,
  },
  {
    title: (
      <>
        <em>128</em> tugas kamu tuntaskan.
      </>
    ),
    desc: "Setiap centang di daftar tugasmu ikut terhitung di sini.",
    art: () => <TicketCard className="w-[min(92%,300px)]" />,
  },
  {
    title: (
      <>
        Matkul paling <em>sibuk.</em>
      </>
    ),
    desc: (
      <>
        <strong>Basis Data</strong> menempati posisi pertama dengan 31 tugas.
      </>
    ),
    art: (p) => (
      <Panel title="Peringkat mata kuliah" unit="Tugas" paper={p.paper}>
        <Ranks
          rows={[
            ["Basis Data", 31, "31"],
            ["Kalkulus", 24, "24"],
            ["DDP", 19, "19"],
            ["Fisika Dasar", 12, "12"],
          ]}
        />
      </Panel>
    ),
  },
  {
    title: (
      <>
        <em>94%</em> tepat waktu.
      </>
    ),
    desc: (
      <>
        <strong>120 dari 128 tugas</strong> kamu tandai selesai sebelum atau tepat saat deadline.
      </>
    ),
    art: () => <Clock />,
  },
  {
    title: (
      <>
        Ritme <em>tugasmu.</em>
      </>
    ),
    desc: (
      <>
        <strong>Kamis</strong> jadi hari paling produktifmu · jam tersibuk <strong>21.00–21.59 WIB</strong>.
      </>
    ),
    art: (p) => (
      <Panel title="Tugas selesai per hari" unit="WIB" paper={p.paper}>
        <Week />
      </Panel>
    ),
  },
  {
    title: (
      <>
        Waktunya <em>fokus.</em>
      </>
    ),
    desc: (
      <>
        <strong>186 jam</strong> terkumpul dari <strong>412 sesi fokus</strong> semester ini.
      </>
    ),
    art: (p) => (
      <Panel title="Durasi fokus" unit="Per matkul" paper={p.paper}>
        <Ranks
          rows={[
            ["Basis Data", 42, "42 j"],
            ["Kalkulus", 35, "35 j"],
            ["DDP", 28, "28 j"],
            ["Fokus bebas", 19, "19 j"],
          ]}
        />
      </Panel>
    ),
  },
  {
    title: (
      <>
        <em>216</em> file diarsipkan.
      </>
    ),
    desc: "Materi kuliah dan lampiran tugas yang tersimpan di My File selama semester ini.",
    art: () => <Folder />,
  },
  {
    title: (
      <>
        Semester ini, <em>versi kamu.</em>
      </>
    ),
    desc: "Simpan kartu yang merangkum tugas, ritme, dan waktu fokusmu semester ini.",
    art: () => <RecapCard className="w-[min(92%,320px)]" />,
  },
]

/** The Wrapped player replica. `compact` = the small one inside the hero feature demo. */
export function WrappedPreview({ compact, className, autoplay = true, interval = MS }: { compact?: boolean; className?: string; autoplay?: boolean; interval?: number }) {
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(!autoplay)
  const [inView, setInView] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.35 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const playing = !paused && inView
  useEffect(() => {
    if (!playing) return
    const t = setTimeout(() => setI((v) => (v + 1) % CHAPTERS.length), interval)
    return () => clearTimeout(t)
  }, [i, playing, interval])

  const go = (d: number) => setI((v) => (v + d + CHAPTERS.length) % CHAPTERS.length)
  const p = PALETTES[i]
  const c = CHAPTERS[i]

  return (
    <div
      ref={ref}
      onMouseEnter={() => !compact && setPaused(true)}
      onMouseLeave={() => !compact && autoplay && setPaused(false)}
      className={cn("@container relative isolate overflow-hidden text-[#fbf8f1] [color-scheme:dark]", compact ? "rounded-xl" : "rounded-[22px] ring-1 ring-white/10", className)}
      style={{ fontFamily: "var(--font-jakarta), system-ui, sans-serif" }}
      aria-roledescription="carousel"
      aria-label="Pratinjau Semester Wrapped"
    >
      {/* the room: per-chapter colour, soft light, grain and record grooves */}
      <motion.div aria-hidden className="absolute inset-0 -z-10" animate={{ backgroundColor: p.room }} transition={{ duration: 0.7 }} />
      <motion.div aria-hidden className="absolute inset-0 -z-10" animate={{ background: `radial-gradient(ellipse at 84% 42%, ${p.light}, transparent 56%)` }} transition={{ duration: 0.7 }} />
      <div aria-hidden className="absolute inset-0 -z-10 opacity-[0.075]" style={{ backgroundImage: "url('/wrapped/grain.webp')", backgroundSize: 110 }} />
      <div
        aria-hidden
        className="absolute inset-[-18%_-40%_-35%_42%] -z-10 -rotate-[16deg] opacity-[0.16]"
        style={{ background: "repeating-radial-gradient(ellipse at 95% 60%, transparent 0 54px, #c6a3c3 55px, transparent 56px 79px)", maskImage: "linear-gradient(95deg, transparent, #000 60%)" }}
      />

      <div className={cn("flex h-full flex-col", compact ? "px-4" : "px-[clamp(16px,4cqw,44px)]")}>
        {/* header */}
        <div className={cn("flex items-center gap-3 border-b border-white/15", compact ? "h-11" : "h-[clamp(48px,8cqw,64px)]")}>
          <span className="flex items-center gap-1.5 text-[clamp(13px,2cqw,18px)] font-extrabold tracking-[-0.055em]">
            <Image src="/brand/trackademia-symbol-white.svg" width={22} height={22} alt="" unoptimized className="size-[1.35em]" /> Trackademia
          </span>
          <span className="hidden items-center gap-2 font-mono text-[10px] text-[#c2b9c8] @md:flex">
            <span className="rounded-pill border border-white/20 px-2 py-0.5 text-[#fbf8f1]">Ganjil</span>1 Agu – 31 Des 2026
          </span>
          {!compact && (
            <button
              onClick={() => setPaused((v) => !v)}
              aria-label={paused ? "Putar" : "Jeda"}
              className="ml-auto grid size-8 place-items-center rounded-full border border-white/25 transition-colors hover:border-white/60 hover:bg-white/10"
            >
              {paused ? <Play className="size-3.5" fill="currentColor" /> : <Pause className="size-3.5" />}
            </button>
          )}
        </div>

        {/* stage */}
        <div
          className={cn(
            "relative grid flex-1 items-center",
            compact ? "min-h-0 grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-3 py-3" : "min-h-[540px] gap-4 py-4 content-center @2xl:min-h-[440px] @2xl:grid-cols-2 @2xl:gap-8"
          )}
        >
          <AnimatePresence mode="wait">
            <motion.div key={i} className="contents" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
              <motion.div
                initial={reduced ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                className={cn("min-w-0", compact ? "order-1" : "order-2 @2xl:order-1")}
              >
                <p className="mb-3 flex items-center gap-2.5 font-mono text-[clamp(9px,1.4cqw,11px)] font-semibold tracking-[0.14em] uppercase" style={{ color: p.accent }}>
                  <i className="inline-block h-0.5 w-5 bg-current" />
                  {i === 0 ? "Kilas balik akademik" : WRAPPED_CHAPTERS[i]}
                </p>
                <h3
                  className={cn(
                    "font-extrabold tracking-[-0.06em] [&_em]:font-serif [&_em]:text-[1.17em] [&_em]:font-normal [&_em]:tracking-[-0.043em]",
                    compact ? "text-[clamp(20px,5.4cqw,32px)] leading-[0.98]" : c.cover ? "text-[clamp(40px,8.6cqw,92px)] leading-[0.95]" : "text-[clamp(32px,6.6cqw,72px)] leading-[0.99]"
                  )}
                  style={{ ["--paper" as string]: p.paper }}
                >
                  <span className="[&_em]:text-[var(--paper)]">{c.title}</span>
                </h3>
                {!compact && <p className="mt-3 max-w-[36ch] text-[clamp(13px,1.8cqw,17px)] leading-relaxed text-[#e1dbe4] [&_strong]:font-bold [&_strong]:text-[#fbf8f1]">{c.desc}</p>}
                {!compact && i === 0 && (
                  <div className="mt-5 flex flex-wrap items-center gap-4">
                    <button
                      onClick={() => go(1)}
                      className="inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-extrabold text-[#201b24] transition-[transform,filter] hover:-translate-y-0.5 hover:brightness-105"
                      style={{ background: p.accent }}
                    >
                      <Play className="size-4" fill="currentColor" /> Putar cerita
                    </button>
                    <span className="font-mono text-[11px] text-[#c2b9c8]">8 bagian</span>
                  </div>
                )}
                {!compact && i === 7 && (
                  <div className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-extrabold text-[#201b24]" style={{ background: p.accent }}>
                    <ArrowDownToLine className="size-4" /> Unduh kartu PNG
                  </div>
                )}
              </motion.div>
              <motion.div
                initial={reduced ? false : { opacity: 0, x: 18, y: 10, scale: 0.94 }}
                animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                transition={{ duration: 0.8, delay: 0.12, ease: [0.19, 1, 0.32, 1] }}
                className={cn("grid min-w-0 place-items-center", compact ? "order-2 [&>*]:!w-[min(100%,170px)] [&>*]:!max-w-[170px]" : "order-1 @2xl:order-2")}
              >
                {c.art(p)}
              </motion.div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* footer: chapter + controls + progress */}
        <div className={cn("pb-3", compact && "pb-2.5")}>
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="font-mono text-[11px]" style={{ color: p.accent }}>
                {two(i + 1)} <i className="text-[#c2b9c8] not-italic">/ {two(CHAPTERS.length)}</i>
              </span>
              <b className="truncate text-[13px] font-semibold">{WRAPPED_CHAPTERS[i]}</b>
            </div>
            {!compact && (
              <div className="flex gap-1.5">
                <button
                  onClick={() => go(-1)}
                  aria-label="Bagian sebelumnya"
                  className="grid size-8 place-items-center rounded-full border border-white/25 transition-colors hover:border-white/60 hover:bg-white/10"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <button
                  onClick={() => go(1)}
                  aria-label="Bagian berikutnya"
                  className="grid size-8 place-items-center rounded-full border border-white/25 transition-colors hover:border-white/60 hover:bg-white/10"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
            )}
          </div>
          <div className="mt-1 flex gap-1.5">
            {CHAPTERS.map((_, k) => (
              <button key={k} onClick={() => setI(k)} aria-label={`Bagian ${k + 1}: ${WRAPPED_CHAPTERS[k]}`} aria-current={k === i ? "step" : undefined} className="flex-1 py-2">
                <span className="relative block h-[3px] overflow-hidden rounded bg-white/20">
                  {k < i && <span className="absolute inset-0" style={{ background: p.accent }} />}
                  {k === i && (
                    <motion.span
                      key={`${i}-${playing}`}
                      className="absolute inset-0 origin-left"
                      style={{ background: p.accent }}
                      initial={{ scaleX: playing ? 0 : 0.5 }}
                      animate={{ scaleX: playing ? 1 : 0.5 }}
                      transition={{ duration: playing ? interval / 1000 : 0.3, ease: "linear" }}
                    />
                  )}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
