"use client"

import { useCallback, useEffect, useRef, useState } from "react"

const cues = ["/wrapped/wrapped-turn.mp3", "/wrapped/turn-ripple.mp3", "/wrapped/turn-pluck.mp3"]
const preference = "trackademia.wrapped.muted"
function readMuted() {
  try { return localStorage.getItem(preference) === "true" } catch { return false }
}

export function useStorySound() {
  const [muted, setMuted] = useState(readMuted)
  const wantsBed = useRef(true)
  const nextCue = useRef(0)
  const bed = useRef<HTMLAudioElement | null>(null)
  const turn = useRef<HTMLAudioElement | null>(null)

  const syncBed = useCallback((silent: boolean) => {
    if (silent || !wantsBed.current || document.hidden) {
      bed.current?.pause()
      return
    }
    if (!bed.current) {
      bed.current = new Audio("/wrapped/wrapped-ambience.mp3")
      bed.current.loop = true
    }
    if (bed.current.paused) void bed.current.play().catch(() => {})
  }, [])

  const setAmbience = useCallback((playing: boolean) => {
    wantsBed.current = playing
    syncBed(muted)
  }, [muted, syncBed])

  const playTurn = useCallback(() => {
    if (muted || document.hidden) return
    const player = turn.current ??= new Audio()
    player.pause()
    player.src = cues[nextCue.current]
    nextCue.current = (nextCue.current + 1) % cues.length
    void player.play().catch(() => {})
  }, [muted])

  const toggleSound = () => {
    const next = !muted
    setMuted(next)
    try { localStorage.setItem(preference, String(next)) } catch {}
    if (next) turn.current?.pause()
    syncBed(next)
  }

  useEffect(() => {
    function stop() {
      bed.current?.pause()
      turn.current?.pause()
    }
    function visibility() {
      if (document.hidden) stop()
      else syncBed(muted)
    }
    // Try on the cover. A normal gesture retries if the browser requires user activation.
    const retryPlayback = () => syncBed(muted)
    syncBed(muted)
    document.addEventListener("pointerup", retryPlayback)
    document.addEventListener("click", retryPlayback, true)
    document.addEventListener("keydown", retryPlayback)
    document.addEventListener("visibilitychange", visibility)
    window.addEventListener("pagehide", stop)
    window.addEventListener("pageshow", visibility)
    return () => {
      document.removeEventListener("pointerup", retryPlayback)
      document.removeEventListener("click", retryPlayback, true)
      document.removeEventListener("keydown", retryPlayback)
      document.removeEventListener("visibilitychange", visibility)
      window.removeEventListener("pagehide", stop)
      window.removeEventListener("pageshow", visibility)
    }
  }, [muted, syncBed])

  useEffect(() => () => {
    bed.current?.pause()
    turn.current?.pause()
  }, [])
  return { muted, toggleSound, setAmbience, playTurn }
}
