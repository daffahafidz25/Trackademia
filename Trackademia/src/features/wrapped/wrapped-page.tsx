"use client"

import Image from "next/image"
import Link from "next/link"
import { ArrowLeft, ArrowRight, Maximize2, Minimize2, Pause, Play, Volume2, VolumeX, X } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"
import { openingDate, useWrappedWindow, type WrappedWindow } from "./use-wrapped-window"
import { useStorySound } from "./use-story-sound"
import { chapters, period, two, type Wrapped } from "./report"
import { StoryScene } from "./story-scenes"
import "./wrapped.css"

const last = chapters.length - 1
/** how long each chapter stays on screen while the story plays (matches .sw-elapsed in wrapped.css) */
const CHAPTER_MS = 11_000

function Story({ w }: { w: Wrapped }) {
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [hidden, setHidden] = useState(false)
  const { muted, toggleSound, setAmbience, playTurn } = useStorySound()
  const touch = useRef<{ x: number; y: number } | null>(null)
  const change = useCallback((target: number, autoplay: boolean) => {
    const next = Math.max(0, Math.min(last, target))
    if (index !== next) {
      playTurn()
      setIndex(next)
    }
    setPlaying(autoplay && next > 0 && next < last)
  }, [index, playTurn])
  const navigate = useCallback((target: number) => change(target, false), [change])
  const start = useCallback(() => {
    setAmbience(true)
    change(1, !window.matchMedia("(prefers-reduced-motion: reduce)").matches)
  }, [change, setAmbience])

  // Autoplay runs on a timer, not on the progress bar's animationend: with "Kurangi animasi" on, every CSS
  // animation is cut to ~0 ms, which used to race the story straight to the last chapter.
  const running = playing && !hidden && index > 0 && index < last
  const left = useRef(CHAPTER_MS)
  const since = useRef(0)
  useEffect(() => {
    left.current = CHAPTER_MS // every chapter starts with its full time
  }, [index])
  useEffect(() => {
    if (!running) return
    since.current = performance.now()
    const timer = setTimeout(() => change(index + 1, true), left.current)
    return () => {
      clearTimeout(timer)
      left.current = Math.max(0, left.current - (performance.now() - since.current)) // pause keeps the rest
    }
  }, [running, index, change])

  const toggle = useCallback(() => {
    if (index === 0 || index === last) start()
    else {
      setPlaying(!playing)
      setAmbience(!playing)
    }
  }, [index, playing, setAmbience, start])

  useEffect(() => {
    const visibility = () => setHidden(document.hidden)
    const keydown = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return
      if (e.key === "ArrowRight") { e.preventDefault(); navigate(index + 1) }
      if (e.key === "ArrowLeft") { e.preventDefault(); navigate(index - 1) }
      if (e.code === "Space" && !(e.target as HTMLElement)?.closest("button, a, input, textarea, [tabindex='0']")) {
        e.preventDefault()
        toggle()
      }
    }
    document.addEventListener("visibilitychange", visibility)
    window.addEventListener("keydown", keydown)
    return () => {
      document.removeEventListener("visibilitychange", visibility)
      window.removeEventListener("keydown", keydown)
    }
  }, [index, navigate, toggle])

  return <div className="sw-player" data-playing={playing && !hidden}>
    <div className="sw-stage" key={index}
      onFocusCapture={e => { if ((e.target as HTMLElement).matches(".sw-ranklist")) setPlaying(false) }}
      onTouchStart={e => {
        if ((e.target as HTMLElement).closest(".sw-ranklist")) setPlaying(false)
        touch.current = e.touches.length === 1 ? {x: e.touches[0].clientX, y: e.touches[0].clientY} : null
      }}
      onTouchCancel={() => { touch.current = null }}
      onTouchEnd={e => {
        if (!touch.current) return
        const dx = e.changedTouches[0].clientX - touch.current.x
        const dy = e.changedTouches[0].clientY - touch.current.y
        touch.current = null
        if (Math.abs(dx) > 55 && Math.abs(dx) > 1.6 * Math.abs(dy)) navigate(index + (dx < 0 ? 1 : -1))
      }}
      onWheel={e => { if ((e.target as HTMLElement).closest(".sw-ranklist")) setPlaying(false) }}>
      <StoryScene w={w} index={index} start={start} replay={start} />
    </div>
    <footer className="sw-footer">
      <div className="sw-foot-row">
        <div className="sw-chapter" aria-live="polite" aria-atomic="true"><span>{two(index + 1)} <i>/ {two(chapters.length)}</i></span><b>{chapters[index]}</b></div>
        <div className="sw-controls">
          <button aria-label={muted ? "Aktifkan suara" : "Matikan suara"} title={muted ? "Aktifkan suara" : "Matikan suara"} onClick={toggleSound}>{muted ? <VolumeX size={17}/> : <Volume2 size={17}/>}</button>
          <button aria-label="Bagian sebelumnya" disabled={!index} onClick={() => navigate(index - 1)}><ArrowLeft size={18}/></button>
          {index > 0 && index < last && <button aria-label={playing ? "Jeda cerita" : "Lanjutkan pemutaran"} onClick={toggle}>{playing ? <Pause size={15}/> : <Play size={15}/>}</button>}
          <button aria-label="Bagian berikutnya" disabled={index === last} onClick={() => navigate(index + 1)}><ArrowRight size={18}/></button>
        </div>
      </div>
      <nav className="sw-progress" aria-label="Pilih bagian cerita">
        {chapters.map((name, i) => <button key={name} aria-label={`Bagian ${i + 1}: ${name}`} aria-current={index === i ? "step" : undefined} onClick={() => navigate(i)}>
          <span className={i < index ? "sw-past" : ""}>{index === i && <i key={index}
            className={index === 0 || index === last ? "sw-static" : "sw-elapsed"}
            style={{animationPlayState: running ? "running" : "paused"}}/>}</span>
        </button>)}
      </nav>
    </footer>
  </div>
}

export function WrappedPage() {
  type Feed = WrappedWindow & (({ available: true } & Wrapped) | { available: false })
  const { data, error, retry } = useWrappedWindow<Feed>("/api/wrapped")
  const w = data?.available ? data : null
  const [expanded, setExpanded] = useState(false)
  const [canExpand, setCanExpand] = useState(false)
  const [screenMessage, setScreenMessage] = useState("")
  const root = useRef<HTMLElement>(null)
  useEffect(() => {
    const change = () => setExpanded(!!document.fullscreenElement)
    const frame = requestAnimationFrame(() => setCanExpand(!!document.fullscreenEnabled))
    document.addEventListener("fullscreenchange", change)
    return () => { cancelAnimationFrame(frame); document.removeEventListener("fullscreenchange", change) }
  }, [])
  async function fullscreen() {
    setScreenMessage("")
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await root.current?.requestFullscreen()
    } catch { setScreenMessage("Browser tidak mengizinkan mode layar penuh.") }
  }

  return <main className="sw-root" ref={root}>
    <div className="sw-shell">
      <header className="sw-header">
        <div className="sw-brand"><Image src="/brand/trackademia-symbol-white.svg" width={29} height={29} alt="" unoptimized/><span>Trackademia</span></div>
        {w && <div className="sw-period"><span className="sw-status">{w.ended ? "Laporan akhir" : "Pratinjau"}</span><span>{w.term} · {period(w)}</span></div>}
        <div className="sw-header-actions">
          {canExpand && <button className="sw-icon" title={expanded ? "Perkecil layar" : "Layar penuh"} aria-label={expanded ? "Perkecil layar" : "Layar penuh"} onClick={fullscreen}>{expanded ? <Minimize2 size={17}/> : <Maximize2 size={17}/>}</button>}
          <Link className="sw-exit" href="/dashboard" aria-label="Kembali ke dashboard"><span>Dashboard</span><X size={17}/></Link>
        </div>
      </header>
      {screenMessage && <p className="sw-screen-msg" role="status">{screenMessage}</p>}
      {data?.available === false ? <section className="sw-load sw-upcoming">
        <p className="sw-kicker"><i aria-hidden="true"/>Semester Wrapped</p>
        <h1 className="sw-heading">Akan <em>datang.</em></h1>
        <p className="sw-desc">Wrapped semester {data.term.toLowerCase()} bisa kamu buka mulai {openingDate(data)} pukul 00.00 WIB.</p>
      </section> : w ? <Story w={w}/> : <div className="sw-load"><p className="sw-kicker"><i/>Semester Wrapped</p>
        <h1 className="sw-heading">{error ? "Cerita belum termuat." : "Merangkai ceritamu…"}</h1>
        <p className="sw-desc" role={error ? "alert" : "status"}>{error || "Menghitung tugas, waktu fokus, dan arsip semester ini."}</p>
        {error && <button className="sw-primary" onClick={retry}>Coba lagi <ArrowRight size={17}/></button>}
      </div>}
    </div>
  </main>
}
