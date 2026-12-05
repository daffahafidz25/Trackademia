"use client"

import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion, useScroll, useTransform } from "motion/react"
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  FolderOpen,
  KeyRound,
  ListTodo,
  Plus,
  ShieldCheck,
  Sparkles,
  Timer,
  Bell,
  Target,
} from "lucide-react"
import { ssoLoginUrl } from "@/lib/api"
import { cn } from "@/lib/utils"
import { CTAButton, EASE, Eyebrow, Logo, Reveal, SectionHeading, SplitReveal, fadeUp, staggerParent } from "@/components/shared/primitives"

/* ───────────────────────────── Marquee ───────────────────────────── */
const MARQUEE = [
  { i: ListTodo, t: "Task Tracker" },
  { i: CalendarDays, t: "Google Calendar Sync" },
  { i: Timer, t: "Focus Timer" },
  { i: FolderOpen, t: "My File × Drive" },
  { i: Sparkles, t: "Semester Wrapped" },
  { i: Bell, t: "Reminder H-1" },
  { i: Target, t: "Progress Tracker" },
  { i: ShieldCheck, t: "SSO UI" },
]
export function Marquee() {
  const row = [...MARQUEE, ...MARQUEE]
  return (
    <section aria-label="Daftar fitur" className="relative border-y border-line py-6">
      <div className="flex overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_12%,#000_88%,transparent)]">
        <div className="flex w-max shrink-0 animate-marquee items-center gap-12 pr-12 hover:[animation-play-state:paused]">
          {row.map(({ i: Icon, t }, k) => (
            <span key={k} className="flex items-center gap-3 text-lg font-semibold whitespace-nowrap text-subtle transition-colors hover:text-strong">
              <Icon className="size-5 text-brand dark:text-glow" />
              {t}
              <span className="ml-9 font-serif text-2xl text-brand/40 italic dark:text-glow/40">✦</span>
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ───────────────────────────── How it works ───────────────────────────── */
const STEPS = [
  {
    n: "01",
    icon: KeyRound,
    t: "Masuk pakai SSO UI",
    d: "Satu klik dengan akun kampus. Tanpa bikin password baru, langsung siap dipakai.",
  },
  {
    n: "02",
    icon: CalendarDays,
    t: "Hubungkan Google",
    d: "Izinkan Calendar & Drive — folder Academic Tracker per semester & matkul dibuat otomatis.",
  },
  {
    n: "03",
    icon: Timer,
    t: "Fokus, lalu chill",
    d: "Kelola tugas, nyalakan focus timer, dan biarkan reminder menjaga deadline-mu.",
  },
]
export function HowItWorks() {
  const ref = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 75%", "end 55%"] })
  const line = useTransform(scrollYProgress, [0, 1], ["0%", "100%"])

  return (
    <section id="cara-kerja" className="relative py-28 sm:py-36">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeading eyebrow="Cara kerja" title="Siap dalam" accent="tiga langkah." desc="Tidak perlu setup ribet. Trackademia bekerja dengan akun yang sudah kamu punya." />

        <div ref={ref} className="relative mt-20">
          {/* progress rail */}
          <div aria-hidden className="absolute top-8 right-[16.6%] left-[16.6%] hidden h-px bg-line md:block">
            <motion.div style={{ width: line }} className="h-full bg-[linear-gradient(90deg,#2563EB,#38BDF8)] shadow-[0_0_14px_var(--brand-glow)]" />
          </div>

          <motion.ol
            variants={staggerParent(0.18)}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: "0px 0px -15% 0px" }}
            className="grid gap-10 md:grid-cols-3 md:gap-6"
          >
            {STEPS.map((s) => {
              const Icon = s.icon
              return (
                <motion.li key={s.n} variants={fadeUp} className="group relative flex flex-col items-center text-center">
                  <motion.div
                    whileHover={{ rotate: -6, scale: 1.08 }}
                    transition={{ type: "spring", stiffness: 300, damping: 15 }}
                    className="glass relative z-10 grid size-16 place-items-center rounded-lg text-brand dark:text-glow"
                  >
                    <Icon className="size-7" />
                    <span className="num absolute -top-2 -right-2 grid size-6 place-items-center rounded-pill bg-brand text-[10px] font-bold text-white">{s.n}</span>
                  </motion.div>
                  <h3 className="mt-6 text-xl font-bold tracking-tight text-strong">{s.t}</h3>
                  <p className="mt-2 max-w-xs text-sm leading-relaxed text-body">{s.d}</p>
                </motion.li>
              )
            })}
          </motion.ol>
        </div>
      </div>
    </section>
  )
}

/* ───────────────────────────── Wrapped showcase (story viewer) ───────────────────────────── */
const STORIES = [
  { k: "Semester ini kamu menuntaskan", big: "128", unit: "tugas", sub: "34 lebih banyak dari semester lalu." },
  { k: "Matkul paling menyita waktu", big: "Basis Data", unit: "", sub: "31 tugas · 42 jam fokus · 18 file." },
  { k: "Ketepatan waktu", big: "94%", unit: "on-time", sub: "Rata-rata selesai 19 jam sebelum deadline." },
  { k: "Hari paling produktif", big: "Kamis", unit: "21.00", sub: "Jam favoritmu buat deep work." },
  { k: "Persona kamu", big: "The Night Owl Strategist", unit: "", sub: "Tenang, terencana, dan selalu tepat waktu.", persona: true },
]
const STORY_MS = 3800

export function WrappedShowcase() {
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.4 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (paused || !inView) return
    const id = setTimeout(() => setI((v) => (v + 1) % STORIES.length), STORY_MS)
    return () => clearTimeout(id)
  }, [i, paused, inView])

  const s = STORIES[i]
  const go = (d: number) => setI((v) => (v + d + STORIES.length) % STORIES.length)

  return (
    <section id="wrapped" className="relative py-28 sm:py-36">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="noise relative isolate overflow-hidden rounded-3xl border border-line bg-[linear-gradient(160deg,#060C22_0%,#0B1A48_55%,#0E2A78_100%)] px-6 py-16 sm:px-12 lg:px-16">
          <div aria-hidden className="absolute -top-40 -left-40 -z-10 size-[36rem] animate-aurora rounded-full opacity-60 blur-3xl" style={{ background: "radial-gradient(closest-side,#1D4ED8,transparent)" }} />
          <div aria-hidden className="absolute -right-32 -bottom-48 -z-10 size-[32rem] animate-aurora rounded-full opacity-50 blur-3xl [animation-delay:-6s]" style={{ background: "radial-gradient(closest-side,#38BDF8,transparent)" }} />

          <div className="grid items-center gap-14 lg:grid-cols-[1.1fr_1fr]">
            <div className="text-white">
              <Reveal>
                <Eyebrow className="border-white/15! bg-white/10! text-sky-200!">Semester Wrapped</Eyebrow>
              </Reveal>
              <h2 className="mt-6 text-[clamp(2rem,4.6vw,3.6rem)] leading-[1.04] font-bold tracking-[-0.035em]">
                <SplitReveal text="Akhir semester, lihat" accent="kilas balikmu." />
              </h2>
              <Reveal delay={0.15}>
                <p className="mt-5 max-w-lg text-base leading-relaxed text-sky-100/80 sm:text-lg">
                  Trackademia merangkum satu semester penuh jadi rangkaian slide interaktif — dari total tugas sampai persona unikmu.
                  Simpan sebagai PNG dan bagikan ke teman.
                </p>
              </Reveal>
              <Reveal delay={0.25} className="mt-8 grid max-w-md grid-cols-3 gap-3">
                {[
                  { v: "6+", l: "statistik" },
                  { v: "1", l: "persona unik" },
                  { v: "PNG", l: "siap share" },
                ].map((k) => (
                  <div key={k.l} className="rounded-lg border border-white/10 bg-white/5 p-4">
                    <p className="num text-2xl font-bold">{k.v}</p>
                    <p className="text-xs text-sky-100/70">{k.l}</p>
                  </div>
                ))}
              </Reveal>
            </div>

            {/* story viewer */}
            <Reveal delay={0.2} className="flex justify-center">
              <div
                ref={boxRef}
                onMouseEnter={() => setPaused(true)}
                onMouseLeave={() => setPaused(false)}
                className="relative aspect-[9/16] w-full max-w-[320px] overflow-hidden rounded-[28px] bg-[linear-gradient(165deg,#0B1B4D_0%,#1D4ED8_60%,#38BDF8_130%)] p-5 text-white shadow-[0_40px_90px_-30px_rgba(56,189,248,0.6)] ring-1 ring-white/15"
              >
                <div className="flex gap-1">
                  {STORIES.map((_, k) => (
                    <button key={k} onClick={() => setI(k)} aria-label={`Slide ${k + 1}`} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/25">
                      <motion.span
                        key={k === i ? `${i}-${paused}-${inView}` : k}
                        className="block h-full bg-white"
                        initial={{ width: k < i ? "100%" : "0%" }}
                        animate={{ width: k < i ? "100%" : k === i && !paused && inView ? "100%" : k === i ? "0%" : "0%" }}
                        transition={{ duration: k === i ? STORY_MS / 1000 : 0, ease: "linear" }}
                      />
                    </button>
                  ))}
                </div>
                <div className="mt-4 flex items-center gap-2 text-xs">
                  <span className="grid size-7 place-items-center rounded-full bg-white/15">
                    <Sparkles className="size-3.5" />
                  </span>
                  <span className="font-semibold">Wrapped · Gasal 2026</span>
                </div>

                <div aria-hidden className="absolute -right-16 bottom-24 size-56 animate-spin-slow rounded-full border-[24px] border-white/[0.07]" />
                <div aria-hidden className="absolute -bottom-10 -left-10 size-40 rounded-full bg-sky-300/20 blur-2xl" />

                <AnimatePresence mode="wait">
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 30, filter: "blur(10px)" }}
                    animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                    exit={{ opacity: 0, y: -20, filter: "blur(8px)" }}
                    transition={{ duration: 0.6, ease: EASE }}
                    className="absolute inset-x-5 top-[30%]"
                  >
                    <p className="text-sm text-sky-100/85">{s.k}</p>
                    {s.persona ? (
                      <p className="mt-3 font-serif text-[2.6rem] leading-[1] italic">{s.big}</p>
                    ) : (
                      <p className={cn("mt-2 leading-none font-bold tracking-tight", s.big.length > 5 ? "text-5xl" : "num text-7xl")}>{s.big}</p>
                    )}
                    {s.unit && <p className="mt-2 font-serif text-2xl italic text-sky-100">{s.unit}</p>}
                    <p className="mt-4 max-w-[15rem] text-sm text-sky-100/80">{s.sub}</p>
                  </motion.div>
                </AnimatePresence>

                <button onClick={() => go(-1)} aria-label="Slide sebelumnya" className="absolute inset-y-16 left-0 w-1/3" />
                <button onClick={() => go(1)} aria-label="Slide berikutnya" className="absolute inset-y-16 right-0 w-1/3" />

                <div className="absolute inset-x-5 bottom-5 flex items-center gap-2">
                  <motion.button whileTap={{ scale: 0.9 }} onClick={() => go(-1)} aria-label="Sebelumnya" className="grid size-10 place-items-center rounded-pill bg-white/15 backdrop-blur-md">
                    <ChevronLeft className="size-4" />
                  </motion.button>
                  <motion.button
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.95 }}
                    className="flex h-10 flex-1 items-center justify-center gap-2 rounded-pill bg-white text-sm font-bold text-[#0B1B4D]"
                  >
                    <Download className="size-4" /> Bagikan / Unduh
                  </motion.button>
                  <motion.button whileTap={{ scale: 0.9 }} onClick={() => go(1)} aria-label="Berikutnya" className="grid size-10 place-items-center rounded-pill bg-white/15 backdrop-blur-md">
                    <ChevronRight className="size-4" />
                  </motion.button>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ───────────────────────────── FAQ ───────────────────────────── */
const FAQS = [
  {
    q: "Apakah Trackademia gratis?",
    a: "Ya. Trackademia gratis untuk mahasiswa. Kamu cukup masuk dengan akun SSO UI tanpa perlu membuat password baru.",
  },
  {
    q: "Data Google Calendar & Drive saya aman?",
    a: "Trackademia hanya meminta izin yang dibutuhkan untuk sinkronisasi jadwal dan membuat folder Academic Tracker. Kamu bisa memutus koneksi kapan saja dari menu Pengaturan.",
  },
  {
    q: "Bagaimana cara kerja sinkronisasi dua arah?",
    a: "Saat kamu membuat atau mengubah tugas maupun jadwal kuliah di Trackademia, agendanya otomatis muncul di Google Calendar. Sebaliknya, kalau jamnya digeser di Google Calendar, waktu di Trackademia ikut ter-update.",
  },
  {
    q: "Apa itu progress tracker di setiap tugas?",
    a: "Kamu bisa memecah tugas jadi beberapa subtugas. Progress dihitung dari jumlah checkbox yang dicentang: 0% Not started, N% In progress, dan 100% Done.",
  },
  {
    q: "Apakah focus timer tetap jalan saat saya pindah halaman?",
    a: "Tetap. Timer muncul sebagai mini-player di pojok layar dan sisa waktunya terlihat di judul tab browser. Saat waktu habis, ada suara alarm dan notifikasi.",
  },
  {
    q: "Kapan Semester Wrapped tersedia?",
    a: "Wrapped Ganjil tersedia 1 Desember–31 Januari dan Wrapped Genap tersedia 1 Juni–31 Juli, mengikuti WIB. Buka banner “Lihat Semester Wrapped Kamu!” di dashboard untuk memutar cerita dan mengunduh kartu ringkasan PNG.",
  },
]
export function FAQ() {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <section id="faq" className="relative py-28 sm:py-36">
      <div className="mx-auto grid max-w-7xl gap-14 px-4 sm:px-6 lg:grid-cols-[1fr_1.4fr]">
        <div className="lg:sticky lg:top-32 lg:self-start">
          <SectionHeading align="left" eyebrow="FAQ" title="Masih ada yang" accent="mengganjal?" desc="Jawaban singkat untuk pertanyaan yang paling sering ditanyakan mahasiswa." />
          <Reveal delay={0.2} className="mt-8">
            <CTAButton variant="ghost" href="mailto:halo@trackademia.id">
              Tanya tim Trackademia <ArrowUpRight className="size-4" />
            </CTAButton>
          </Reveal>
        </div>

        <motion.ul variants={staggerParent(0.07)} initial="hidden" whileInView="show" viewport={{ once: true, margin: "0px 0px -10% 0px" }} className="space-y-3">
          {FAQS.map((f, i) => {
            const isOpen = open === i
            return (
              <motion.li
                key={f.q}
                variants={fadeUp}
                className={cn("surface overflow-hidden rounded-lg transition-[border-color,box-shadow] duration-300", isOpen && "border-brand/40 shadow-[var(--shadow-pop)]")}
              >
                <h3>
                  <button
                    onClick={() => setOpen(isOpen ? null : i)}
                    aria-expanded={isOpen}
                    aria-controls={`faq-${i}`}
                    className="group flex w-full items-center justify-between gap-6 px-6 py-5 text-left"
                  >
                    <span className="flex items-center gap-4">
                      <span className="num text-xs font-semibold text-subtle">{String(i + 1).padStart(2, "0")}</span>
                      <span className="text-base font-semibold text-strong transition-colors group-hover:text-brand sm:text-[1.05rem] dark:group-hover:text-glow">{f.q}</span>
                    </span>
                    <motion.span
                      animate={{ rotate: isOpen ? 135 : 0 }}
                      transition={{ type: "spring", stiffness: 300, damping: 20 }}
                      className={cn("grid size-8 shrink-0 place-items-center rounded-pill border transition-colors", isOpen ? "border-brand bg-brand text-white" : "border-line text-strong")}
                    >
                      <Plus className="size-4" />
                    </motion.span>
                  </button>
                </h3>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      id={`faq-${i}`}
                      key="c"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.45, ease: EASE }}
                    >
                      <motion.p initial={{ y: -8 }} animate={{ y: 0 }} className="px-6 pb-6 pl-[3.75rem] text-sm leading-relaxed text-body sm:text-[0.95rem]">
                        {f.a}
                      </motion.p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.li>
            )
          })}
        </motion.ul>
      </div>
    </section>
  )
}

/* ───────────────────────────── Final CTA ───────────────────────────── */
export function FinalCTA() {
  return (
    <section id="mulai" className="relative px-4 pb-24 sm:px-6">
      <Reveal className="mx-auto max-w-7xl">
        <div className="noise relative isolate overflow-hidden rounded-3xl border border-line px-6 py-20 text-center sm:py-28">
          <div aria-hidden className="absolute inset-0 -z-20 bg-canvas" />
          <div
            aria-hidden
            className="absolute top-1/2 left-1/2 -z-10 aspect-square w-[140%] -translate-x-1/2 -translate-y-1/2 animate-spin-slow opacity-70 [animation-duration:22s]"
            style={{ background: "conic-gradient(from 0deg, transparent 0deg, #1D4ED8 60deg, #38BDF8 120deg, transparent 180deg, #3B82F6 260deg, transparent 320deg)" }}
          />
          <div aria-hidden className="absolute inset-px -z-10 rounded-[calc(var(--radius-3xl)-1px)] bg-[color-mix(in_oklab,var(--bg-canvas)_62%,transparent)] backdrop-blur-3xl" />
          <div aria-hidden className="grid-bg absolute inset-0 -z-10 opacity-50 [mask-image:radial-gradient(ellipse_at_center,#000_20%,transparent_70%)]" />

          <h2 className="mx-auto max-w-3xl text-[clamp(2.2rem,5.6vw,4.4rem)] leading-[1.02] font-extrabold tracking-[-0.04em] text-strong">
            <SplitReveal text="Semester depan, mulai lebih" accent="chill." />
          </h2>
          <Reveal delay={0.15}>
            <p className="mx-auto mt-6 max-w-xl text-base text-body sm:text-lg">
              Gabung sekarang, hubungkan Google Calendar dalam 30 detik, dan biarkan Trackademia mengurus sisanya.
            </p>
          </Reveal>
          <Reveal delay={0.25} className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <CTAButton size="lg" magnetic href={ssoLoginUrl()}>
              <ShieldCheck className="size-[18px]" /> Masuk dengan SSO UI
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </CTAButton>
            <CTAButton size="lg" variant="ghost" href="#fitur">
              Jelajahi fitur
            </CTAButton>
          </Reveal>
        </div>
      </Reveal>
    </section>
  )
}

/* ───────────────────────────── Footer ───────────────────────────── */
const FOOT = [
  { h: "Produk", l: ["Task Tracker", "Google Calendar", "Focus Timer", "My File", "Semester Wrapped"] },
  { h: "Sumber", l: ["Panduan", "FAQ", "Kebijakan Privasi", "Syarat Layanan"] },
  { h: "Tim", l: ["Fada", "Dewa", "Radit"] },
]
export function Footer() {
  return (
    <footer className="relative overflow-hidden border-t border-line pt-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <motion.div
          variants={staggerParent(0.08)}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true }}
          className="grid gap-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]"
        >
          <motion.div variants={fadeUp}>
            <Logo />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-body">Track semua urusan kuliah, lalu chill. Dibuat untuk mahasiswa, oleh mahasiswa.</p>
          </motion.div>
          {FOOT.map((c) => (
            <motion.div key={c.h} variants={fadeUp}>
              <p className="text-xs font-bold tracking-wider text-subtle uppercase">{c.h}</p>
              <ul className="mt-4 space-y-2.5">
                {c.l.map((l) => (
                  <li key={l}>
                    <a href="#top" className="group inline-flex items-center gap-1 text-sm text-body transition-colors hover:text-strong">
                      <span className="relative">
                        {l}
                        <span className="absolute -bottom-0.5 left-0 h-px w-full origin-right scale-x-0 bg-brand transition-transform duration-300 group-hover:origin-left group-hover:scale-x-100 dark:bg-glow" />
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </motion.div>
          ))}
        </motion.div>

        <div className="mt-16 flex flex-col items-center justify-between gap-4 border-t border-line py-6 text-xs text-subtle sm:flex-row">
          <p>© 2026 Trackademia · Proyek DDP</p>
          <p className="inline-flex items-center gap-1.5">
            Track it. <span className="font-serif text-sm italic">Then chill.</span>
          </p>
        </div>
      </div>

      <motion.p
        aria-hidden
        initial={{ y: "40%", opacity: 0 }}
        whileInView={{ y: "0%", opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 1.4, ease: EASE }}
        className="pointer-events-none -mb-[0.22em] text-center text-[clamp(2.75rem,12.5vw,12rem)] leading-none font-extrabold tracking-[-0.05em] whitespace-nowrap select-none"
        style={{
          background: "linear-gradient(180deg, color-mix(in oklab, var(--brand-primary) 30%, transparent), transparent 85%)",
          WebkitBackgroundClip: "text",
          backgroundClip: "text",
          color: "transparent",
        }}
      >
        trackademia
      </motion.p>
    </footer>
  )
}
