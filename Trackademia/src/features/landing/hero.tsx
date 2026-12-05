"use client"

import { useRef } from "react"
import { motion, useScroll, useTransform } from "motion/react"
import { ArrowRight, PlayCircle, ShieldCheck, Sparkles } from "lucide-react"
import { ssoLoginUrl } from "@/lib/api"
import { ShaderAnimation } from "@/components/ui/shader-animation"
import { useTheme } from "@/components/shared/theme-provider"
import { CTAButton, EASE, SplitReveal, useIntro } from "@/components/shared/primitives"
import { FeatureDemo } from "./feature-demo"

export function Hero() {
  const { ready } = useIntro()
  const { theme } = useTheme()
  const ref = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] })
  const shaderY = useTransform(scrollYProgress, [0, 1], ["0%", "25%"])
  const shaderOpacity = useTransform(scrollYProgress, [0, 0.7], [1, 0.25])
  const copyY = useTransform(scrollYProgress, [0, 0.4], [0, -60])
  const copyOpacity = useTransform(scrollYProgress, [0, 0.35], [1, 0])

  const enter = (delay: number) => ({
    initial: { opacity: 0, y: 24, filter: "blur(10px)" },
    animate: ready ? { opacity: 1, y: 0, filter: "blur(0px)" } : {},
    transition: { duration: 1, delay, ease: EASE },
  })

  return (
    <section ref={ref} id="top" className="relative isolate overflow-hidden pt-32 pb-24 sm:pt-40">
      {/* ── animated gradient shader background ── */}
      <motion.div
        aria-hidden
        className="absolute inset-x-0 top-0 -z-20 h-[110vh] min-h-[760px] [mask-image:linear-gradient(180deg,#000_0%,#000_52%,transparent_96%)]"
        style={{ y: shaderY, opacity: shaderOpacity }}
      >
        <motion.div
          className="h-full w-full"
          initial={{ scale: 1.15, opacity: 0 }}
          animate={ready ? { scale: 1, opacity: 1 } : {}}
          transition={{ duration: 1.8, ease: EASE }}
        >
          <ShaderAnimation variant={theme} speed={0.55} />
        </motion.div>
        {/* readability vignette behind the headline */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 52% 38% at 50% 32%, color-mix(in oklab, var(--bg-canvas) 62%, transparent) 0%, color-mix(in oklab, var(--bg-canvas) 20%, transparent) 60%, transparent 85%)",
          }}
        />
      </motion.div>
      <div aria-hidden className="grid-bg absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_70%_50%_at_50%_0%,#000_30%,transparent_75%)] opacity-60" />

      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <motion.div style={{ y: copyY, opacity: copyOpacity }} className="mx-auto flex max-w-4xl flex-col items-center text-center">
          <motion.a
            href="#wrapped"
            {...enter(0.15)}
            whileHover={{ scale: 1.03 }}
            className="glass group mb-8 inline-flex items-center gap-2 rounded-pill py-1.5 pr-3 pl-1.5 text-[13px] font-medium text-body"
          >
            <span className="inline-flex items-center gap-1 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#38BDF8)] px-2.5 py-0.5 text-[11px] font-bold text-white">
              <Sparkles className="size-3" /> Baru
            </span>
            Semester Wrapped · Juni & Desember
            <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </motion.a>

          <h1 className="text-[clamp(2.6rem,7.4vw,5.6rem)] leading-[0.98] font-extrabold tracking-[-0.045em] text-strong">
            <SplitReveal text="Track semua urusan kuliah," animateNow={ready} delay={0.25} />
            <br className="hidden sm:block" />
            <SplitReveal text="lalu" accent="chill." animateNow={ready} delay={0.55} />
          </h1>

          <motion.p {...enter(0.75)} className="mt-7 max-w-2xl text-base leading-relaxed text-body sm:text-lg">
            Trackademia menyatukan jadwal kuliah, deadline, file materi, dan focus timer dalam satu ruang yang tenang —
            tersinkron otomatis dengan Google Calendar &amp; Drive.
          </motion.p>

          <motion.div {...enter(0.9)} className="mt-10 flex flex-col items-center gap-3 sm:flex-row">
            <CTAButton size="lg" magnetic href={ssoLoginUrl()}>
              <ShieldCheck className="size-[18px]" />
              Masuk dengan SSO UI
              <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
            </CTAButton>
            <CTAButton size="lg" variant="ghost" href="#demo">
              <PlayCircle className="size-[18px] text-brand dark:text-glow" />
              Lihat demo fitur
            </CTAButton>
          </motion.div>

          <motion.div {...enter(1.05)} className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[13px] text-subtle">
            {["Tanpa password baru", "Gratis untuk mahasiswa", "Sinkron Google Calendar"].map((t) => (
              <span key={t} className="inline-flex items-center gap-1.5">
                <span className="size-1 rounded-full bg-brand dark:bg-glow" />
                {t}
              </span>
            ))}
          </motion.div>
        </motion.div>

        <motion.div
          id="demo"
          className="mt-20 scroll-mt-28"
          initial={{ opacity: 0, y: 80, rotateX: 18, scale: 0.94 }}
          animate={ready ? { opacity: 1, y: 0, rotateX: 0, scale: 1 } : {}}
          transition={{ duration: 1.4, delay: 1.0, ease: EASE }}
          style={{ transformPerspective: 1400 }}
        >
          <FeatureDemo start={ready} />
        </motion.div>
      </div>
    </section>
  )
}
