/**
 * "Suara latar fokus": a looping brown-noise track generated in the browser (no audio file to ship).
 * Besides helping concentration, audible media playback is what Chrome requires before it lets a page open its
 * Picture-in-Picture window automatically when the user switches tabs (Media Session "enterpictureinpicture").
 */
let el: HTMLAudioElement | null = null

function brownNoiseWav(seconds = 12, rate = 22050): string {
  const n = seconds * rate
  const data = new Int16Array(n)
  let last = 0
  for (let i = 0; i < n; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02
    data[i] = Math.max(-1, Math.min(1, last * 3.5)) * 0x7fff
  }
  // soften the loop seam
  const fade = Math.floor(rate * 0.25)
  for (let i = 0; i < fade; i++) {
    const g = i / fade
    data[i] *= g
    data[n - 1 - i] *= g
  }
  const buf = new ArrayBuffer(44 + n * 2)
  const v = new DataView(buf)
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  str(0, "RIFF")
  v.setUint32(4, 36 + n * 2, true)
  str(8, "WAVE")
  str(12, "fmt ")
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  str(36, "data")
  v.setUint32(40, n * 2, true)
  new Int16Array(buf, 44).set(data)
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }))
}

/** Start (or resume) the noise. Returns false when the browser blocked playback (no user gesture yet). */
export async function playAmbient(volume: number): Promise<boolean> {
  if (typeof window === "undefined") return false
  try {
    if (!el) {
      el = new Audio(brownNoiseWav())
      el.loop = true
    }
    el.volume = Math.max(0.02, Math.min(1, volume))
    await el.play()
    return true
  } catch {
    return false
  }
}

export function setAmbientVolume(volume: number) {
  if (el) el.volume = Math.max(0.02, Math.min(1, volume))
}

export function pauseAmbient() {
  el?.pause()
}
