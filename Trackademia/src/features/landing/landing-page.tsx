"use client"

import { MotionConfig } from "motion/react"
import { Bento } from "./bento"
import { Hero } from "./hero"
import { Navbar } from "./navbar"
import { Preloader } from "./preloader"
import { IntroProvider } from "@/components/shared/primitives"
import { FAQ, FinalCTA, Footer, HowItWorks, Marquee, WrappedShowcase } from "./sections"

export function LandingPage() {
  return (
    <MotionConfig reducedMotion="user">
      <IntroProvider>
        <Preloader />
        <Navbar />
        {/* clip decorative glows so mobile layout viewport never widens */}
        <div className="overflow-x-clip">
          <main className="relative">
            <Hero />
            <Marquee />
            <Bento />
            <HowItWorks />
            <WrappedShowcase />
            <FAQ />
            <FinalCTA />
          </main>
          <Footer />
        </div>
      </IntroProvider>
    </MotionConfig>
  )
}
