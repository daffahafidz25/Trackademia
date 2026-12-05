/**
 * Tiny WebAudio sound kit (no audio files). Browsers keep an AudioContext suspended until the user interacts with the
 * page, so `primeAudio()` resumes it on the first click/keypress; sounds before that are silently skipped.
 */
let ctx: AudioContext | null = null

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null
  try {
    ctx ??= new AudioContext()
    return ctx
  } catch {
    return null
  }
}

let primed = false
export function primeAudio() {
  if (primed || typeof window === "undefined") return
  primed = true
  const resume = () => {
    void audio()?.resume()
    window.removeEventListener("pointerdown", resume)
    window.removeEventListener("keydown", resume)
  }
  window.addEventListener("pointerdown", resume)
  window.addEventListener("keydown", resume)
}

function tone(ac: AudioContext, freq: number, at: number, dur: number, peak: number, type: OscillatorType = "sine") {
  const o = ac.createOscillator()
  const g = ac.createGain()
  o.type = type
  o.frequency.value = freq
  const t = ac.currentTime + at
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + 0.015)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(ac.destination)
  o.start(t)
  o.stop(t + dur + 0.05)
}

/** Short two-note "ding" for an incoming notification; `urgent` (overdue) uses a lower, double pattern. */
export function playNotifSound(urgent = false, volume = 1) {
  const ac = audio()
  if (!ac || volume <= 0) return
  // a test from Pengaturan is itself a click, so a suspended context may be resumed right here
  if (ac.state !== "running") {
    // never queue sounds for later (they'd all burst out on the first click)
    if (!navigator.userActivation?.isActive) return
    void ac.resume()
  }
  const v = Math.min(1, volume)
  if (urgent) {
    tone(ac, 660, 0, 0.22, 0.16 * v, "triangle")
    tone(ac, 660, 0.26, 0.22, 0.16 * v, "triangle")
    tone(ac, 523, 0.52, 0.4, 0.14 * v, "triangle")
  } else {
    tone(ac, 988, 0, 0.35, 0.14 * v)
    tone(ac, 1319, 0.12, 0.5, 0.12 * v)
  }
}
