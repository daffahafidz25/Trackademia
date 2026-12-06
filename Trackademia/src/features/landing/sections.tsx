"use client"

import { WrappedPreview } from "./wrapped-preview"
import { useRef, useState } from "react"
import { AnimatePresence, motion, useScroll, useTransform } from "motion/react"
import { ArrowRight, ArrowUpRight, CalendarDays, FolderOpen, KeyRound, LayoutGrid, ListTodo, PlayCircle, Plus, ShieldCheck, Sparkles, Timer, Bell, Target } from "lucide-react"
import { ssoLoginUrl } from "@/lib/api"
import { cn } from "@/lib/utils"
import { CTAButton, EASE, Logo, Reveal, SectionHeading, SplitReveal, fadeUp, staggerParent } from "@/components/shared/primitives"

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

          <motion.ol variants={staggerParent(0.18)} initial="hidden" whileInView="show" viewport={{ once: true, margin: "0px 0px -15% 0px" }} className="grid gap-10 md:grid-cols-3 md:gap-6">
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

/* ───────────────────────────── Wrapped showcase ─────────────────────────────
   Mirrors the real Semester Wrapped player (features/wrapped): record-room palette, album cover, 8 chapters. */
export function WrappedShowcase() {
  return (
    <section id="wrapped" className="relative py-28 sm:py-36">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="relative isolate overflow-hidden rounded-3xl border border-white/10 bg-[#141017] px-4 py-14 sm:px-10 sm:py-16 lg:px-14">
          <div aria-hidden className="absolute -right-40 -bottom-56 -z-10 size-[40rem] rounded-full opacity-70 blur-3xl" style={{ background: "radial-gradient(closest-side,#593c73,transparent)" }} />
          <div aria-hidden className="absolute -top-48 -left-40 -z-10 size-[32rem] rounded-full opacity-40 blur-3xl" style={{ background: "radial-gradient(closest-side,#30493b,transparent)" }} />
          <div aria-hidden className="absolute inset-0 -z-10 opacity-[0.07]" style={{ backgroundImage: "url('/wrapped/grain.webp')", backgroundSize: 110 }} />

          <div className="grid items-end gap-8 text-[#fbf8f1] lg:grid-cols-[1.2fr_1fr]">
            <div>
              <Reveal>
                <p className="flex items-center gap-2.5 font-mono text-[11px] font-semibold tracking-[0.14em] text-[#d5f978] uppercase">
                  <i className="inline-block h-0.5 w-6 bg-current" /> Semester Wrapped
                </p>
              </Reveal>
              <Reveal delay={0.08}>
                <h2 className="mt-5 text-[clamp(2.3rem,5.4vw,4.4rem)] leading-[0.98] font-extrabold tracking-[-0.055em]">
                  Satu semester, <em className="font-serif text-[1.15em] font-normal tracking-[-0.04em] text-[#c5abff]">diputar ulang.</em>
                </h2>
              </Reveal>
              <Reveal delay={0.15}>
                <p className="mt-5 max-w-xl text-base leading-relaxed text-[#e1dbe4] sm:text-lg">
                  Tiap akhir semester, Trackademia merangkum perjalananmu jadi <b className="text-[#fbf8f1]">8 bagian cerita</b> — tugas yang kamu tuntaskan, matkul tersibuk, ketepatan deadline, ritme
                  harian, waktu fokus, sampai arsip My File. Ditutup kartu persona yang bisa kamu unduh sebagai PNG.
                </p>
              </Reveal>
            </div>
            <Reveal delay={0.2} className="grid gap-2 sm:grid-cols-3 lg:grid-cols-1">
              {[
                ["Ganjil", "1 Des – 31 Jan"],
                ["Genap", "1 Jun – 31 Jul"],
                ["Kartu PNG", "siap dibagikan"],
              ].map(([a, b]) => (
                <div key={a} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3">
                  <span className="text-sm font-bold">{a}</span>
                  <span className="font-mono text-[11px] text-[#c2b9c8]">{b}</span>
                </div>
              ))}
            </Reveal>
          </div>

          <Reveal delay={0.1} y={40} className="mt-10">
            <WrappedPreview className="shadow-[0_40px_90px_-30px_rgba(89,60,115,0.9)]" />
          </Reveal>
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
            <p className="mx-auto mt-6 max-w-xl text-base text-body sm:text-lg">Gabung sekarang, hubungkan Google Calendar dalam 30 detik, dan biarkan Trackademia mengurus sisanya.</p>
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
const PRODUCT_LINKS: [string, string, typeof PlayCircle][] = [
  ["Lihat demo", "#demo", PlayCircle],
  ["Lihat fitur", "#fitur", LayoutGrid],
  ["Semester Wrapped", "#wrapped", Sparkles],
]
const TEAM = ["Daffa Hafidz Ibni", "I Dewa Ananta Widya Wardhana", "Muhamad Raditya Pratama"]

export function Footer() {
  return (
    <footer className="relative overflow-hidden border-t border-line pt-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <motion.div variants={staggerParent(0.08)} initial="hidden" whileInView="show" viewport={{ once: true }} className="grid gap-12 md:grid-cols-[1.5fr_1fr_1.2fr]">
          <motion.div variants={fadeUp}>
            <Logo />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-body">Track semua urusan kuliah, lalu chill. Dibuat untuk mahasiswa, oleh mahasiswa.</p>
            <CTAButton href={ssoLoginUrl()} className="mt-6">
              <ShieldCheck className="size-4" /> Masuk dengan SSO UI
              <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
            </CTAButton>
            <p className="mt-2.5 text-xs text-subtle">Pakai akun SSO UI — tanpa password baru.</p>
          </motion.div>

          <motion.div variants={fadeUp}>
            <p className="text-xs font-bold tracking-wider text-subtle uppercase">Produk</p>
            <ul className="mt-4 space-y-2.5">
              {PRODUCT_LINKS.map(([label, href, Icon]) => (
                <li key={href}>
                  <a href={href} className="group inline-flex items-center gap-2 text-sm text-body transition-colors hover:text-strong">
                    <Icon className="size-4 text-brand transition-transform duration-300 group-hover:scale-110 dark:text-glow" />
                    <span className="relative">
                      {label}
                      <span className="absolute -bottom-0.5 left-0 h-px w-full origin-right scale-x-0 bg-brand transition-transform duration-300 group-hover:origin-left group-hover:scale-x-100 dark:bg-glow" />
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </motion.div>

          <motion.div variants={fadeUp}>
            <p className="text-xs font-bold tracking-wider text-subtle uppercase">Tim</p>
            <ul className="mt-4 space-y-2.5">
              {TEAM.map((name) => (
                <li key={name} className="flex items-center gap-2.5 text-sm text-body">
                  <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-pill bg-brand-soft text-[10px] font-bold text-brand dark:text-glow">
                    {name
                      .split(" ")
                      .filter((w) => w.length > 1)
                      .slice(0, 2)
                      .map((w) => w[0])
                      .join("")}
                  </span>
                  {name}
                </li>
              ))}
            </ul>
          </motion.div>
        </motion.div>

        <div className="mt-16 flex flex-col items-center justify-between gap-4 border-t border-line py-6 text-xs text-subtle sm:flex-row">
          <p>© 2026 Trackademia · Proyek DDP</p>
          <nav aria-label="Informasi layanan" className="flex flex-wrap justify-center gap-x-5 gap-y-2">
            <a className="underline underline-offset-4 hover:text-strong" href="/privacy-policy.html">Kebijakan Privasi</a>
            <a className="underline underline-offset-4 hover:text-strong" href="/terms-of-service.html">Ketentuan Layanan</a>
          </nav>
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
