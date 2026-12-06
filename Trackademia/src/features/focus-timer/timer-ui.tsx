"use client"

import { useState, type ReactNode } from "react"
import { Brain, Coffee, Pencil, PictureInPicture2, Sparkles, Volume2, VolumeX } from "lucide-react"
import { cn } from "@/lib/utils"
import { isFocusPhase, type Mode, type TimerCfg, useFocusTimer } from "./timer"

/* Building blocks shared by the floating panel and the Picture-in-Picture window.
   They use CSS transitions only: the PiP window keeps rendering while the main tab is hidden, but motion's
   requestAnimationFrame loop (owned by the main tab) would be paused there. */

export const fmtClock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`

export const MODES: [Mode, string, typeof Brain][] = [
  ["pomo", "Pomodoro", Brain],
  ["long", "Istirahat panjang", Coffee],
  ["custom", "Kustom", Sparkles],
]

const GRAD = "bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] text-white shadow-[0_8px_20px_-10px_rgba(37,99,235,0.9)]"

export function TimerRing({ size, stroke = 10, children }: { size: number; stroke?: number; children?: ReactNode }) {
  const t = useFocusTimer()
  const focus = isFocusPhase(t.mode, t.phase)
  const r = (size - stroke) / 2 - 2
  const c = 2 * Math.PI * r
  const pct = t.total ? 1 - t.left / t.total : 0
  const id = `ring-${size}`
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90" aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={focus ? "#1D4ED8" : "#059669"} />
            <stop offset="100%" stopColor={focus ? "#38BDF8" : "#34D399"} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border-glass)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          className="transition-[stroke-dashoffset] duration-300 ease-linear"
          style={{ filter: "drop-shadow(0 0 8px color-mix(in oklab, var(--brand-glow) 55%, transparent))" }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  )
}

export function ModePills({ compact }: { compact?: boolean }) {
  const t = useFocusTimer()
  return (
    <div className="grid grid-cols-3 gap-1 rounded-pill border border-line bg-[var(--bg-surface-solid)] p-1" role="radiogroup" aria-label="Mode timer">
      {MODES.map(([m, label, Icon]) => (
        <button
          key={m}
          role="radio"
          aria-checked={t.mode === m}
          onClick={() => t.setMode(m)}
          className={cn(
            "flex min-h-9 items-center justify-center gap-1 rounded-pill px-2 py-1 text-center text-xs leading-tight font-semibold transition-all duration-300",
            t.mode === m ? GRAD : "text-body hover:bg-muted hover:text-strong"
          )}
        >
          {!compact && <Icon className="size-3.5 shrink-0" />}
          <span>{m === "long" && compact ? "Panjang" : label}</span>
        </button>
      ))}
    </div>
  )
}

/** Pomodoro: "Fokus 25 mnt | Istirahat 5 mnt" — picks the phase */
export function PhaseSwitch() {
  const t = useFocusTimer()
  if (t.mode !== "pomo") return null
  return (
    <div className="grid grid-cols-2 gap-1 rounded-pill border border-line bg-[var(--bg-surface-solid)] p-1" role="radiogroup" aria-label="Fase Pomodoro">
      {(
        [
          ["focus", `Fokus ${t.cfg.focus} mnt`],
          ["break", `Istirahat ${t.cfg.break} mnt`],
        ] as const
      ).map(([p, label]) => (
        <button
          key={p}
          role="radio"
          aria-checked={t.phase === p}
          onClick={() => t.phase !== p && t.selectPhase(p)}
          className={cn(
            "num rounded-pill px-2 py-1.5 text-xs font-semibold transition-all duration-300",
            t.phase === p ? (p === "focus" ? GRAD : "bg-mk-emerald text-white shadow-[0_8px_20px_-10px_rgba(16,185,129,0.9)]") : "text-body hover:bg-muted hover:text-strong"
          )}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

export function DurationFields() {
  const t = useFocusTimer()
  const fields: [keyof TimerCfg, string][] =
    t.mode === "pomo"
      ? [
          ["focus", "Fokus (mnt)"],
          ["break", "Istirahat (mnt)"],
        ]
      : t.mode === "long"
        ? [["long", "Istirahat panjang (mnt)"]]
        : [["custom", "Durasi (mnt)"]]
  return (
    <div>
      <div className={cn("grid gap-2", fields.length > 1 && "grid-cols-2")}>
        {fields.map(([k, l]) => (
          <DurationField key={`${t.mode}-${k}`} label={l} value={t.cfg[k]} disabled={t.active} onCommit={(v) => t.setCfg({ [k]: v })} />
        ))}
      </div>
      {t.active && <p className="mt-1.5 text-[11px] text-subtle">Reset timer untuk mengubah durasi.</p>}
    </div>
  )
}

function DurationField({ label, value, disabled, onCommit }: { label: string; value: number; disabled: boolean; onCommit: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft !== null && +draft > 0) onCommit(+draft)
    setDraft(null)
  }
  return (
    <label className={cn("block rounded-lg border border-line bg-[var(--bg-surface-solid)] px-3 py-1.5 transition-colors focus-within:border-brand", disabled && "opacity-60")}>
      <span className="block text-[11px] font-semibold text-subtle">{label}</span>
      <input
        type="number"
        min={1}
        max={180}
        disabled={disabled}
        value={draft ?? value}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && commit()}
        className="num w-full bg-transparent text-base font-semibold text-strong outline-none disabled:cursor-not-allowed"
      />
    </label>
  )
}

export const btnPrimary = cn("flex items-center justify-center gap-2 rounded-pill font-bold transition-transform duration-150 active:scale-95", GRAD)
export const btnGhost = "grid place-items-center rounded-pill border border-line bg-[var(--bg-surface-solid)] text-body transition-[color,transform] duration-150 hover:text-strong active:scale-90"

/** "Pop-up saat pindah tab" + "Suara latar fokus" (the noise is what lets Chrome open the pop-up on its own). */
export function PopupSettings() {
  const t = useFocusTimer()
  const on = t.ambient > 0
  return (
    <div className="space-y-2.5">
      <label className="flex cursor-pointer items-start gap-2.5">
        <input type="checkbox" checked={t.autoPip} onChange={(e) => t.setAutoPip(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[var(--brand-primary)]" />
        <span>
          <span className="flex items-center gap-1.5 text-xs font-semibold text-strong">
            <PictureInPicture2 className="size-3.5 text-brand dark:text-glow" /> Pop-up timer saat pindah tab
          </span>
          <span className="mt-0.5 block text-[11px] leading-snug text-subtle">Muncul di atas tab/aplikasi lain selama timer berjalan, tertutup lagi saat kamu kembali ke Trackademia.</span>
        </span>
      </label>
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => t.setAmbient(on ? 0 : 0.35)}
          aria-pressed={on}
          aria-label={on ? "Matikan suara latar fokus" : "Nyalakan suara latar fokus"}
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-pill border transition-colors",
            on ? "border-brand/40 bg-brand-soft text-brand dark:text-glow" : "border-line text-subtle hover:text-strong"
          )}
        >
          {on ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-strong">Suara latar fokus {on && <span className="font-normal text-subtle">· brown noise</span>}</p>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={t.ambient}
            onChange={(e) => t.setAmbient(+e.target.value)}
            aria-label="Volume suara latar fokus"
            className="mt-1 h-1.5 w-full cursor-pointer accent-[var(--brand-primary)]"
          />
        </div>
      </div>
      {t.autoPip && !on && t.pipSupported && (
        <p className="rounded-lg bg-mk-amber/10 px-2.5 py-2 text-[11px] leading-snug text-body">
          Chrome hanya mengizinkan pop-up terbuka sendiri saat halaman memutar suara — nyalakan <b>suara latar</b>, atau buka manual lewat ikon pop-up.
        </p>
      )}
      {!t.pipSupported && <p className="text-[11px] leading-snug text-subtle">Pop-up di luar tab butuh Chrome atau Edge terbaru.</p>}
    </div>
  )
}

/** The big mm:ss. In Kustom mode (before starting) it is a button: click it and type the minutes right there. */
export function ClockText({ className }: { className: string }) {
  const t = useFocusTimer()
  const [edit, setEdit] = useState<string | null>(null)
  const editable = t.mode === "custom" && !t.active
  const commit = () => {
    const v = Math.round(Number(edit))
    if (v > 0) t.setCfg({ custom: Math.min(180, v) })
    setEdit(null)
  }
  if (edit !== null && editable)
    return (
      <span className={cn(className, "inline-flex items-baseline justify-center gap-1")}>
        <input
          autoFocus
          type="number"
          inputMode="numeric"
          min={1}
          max={180}
          value={edit}
          onChange={(e) => setEdit(e.target.value.slice(0, 3))}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit()
            if (e.key === "Escape") setEdit(null)
          }}
          aria-label="Durasi kustom dalam menit"
          className="num w-[3ch] border-b-2 border-brand bg-transparent text-center text-strong outline-none [appearance:textfield] dark:border-glow [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <span className="text-[0.32em] font-semibold text-subtle">mnt</span>
      </span>
    )
  if (!editable)
    return (
      <p className={className} role="timer" aria-live="off" aria-label={`Sisa waktu ${fmtClock(t.left)}`}>
        {fmtClock(t.left)}
      </p>
    )
  return (
    <button
      type="button"
      onClick={() => setEdit(String(t.cfg.custom))}
      title="Klik untuk ubah durasi"
      aria-label={`Durasi kustom ${t.cfg.custom} menit. Klik untuk mengubah`}
      className={cn(className, "group relative cursor-text rounded-lg px-1 transition-colors hover:bg-brand-soft/60 hover:text-brand dark:hover:text-glow")}
    >
      {fmtClock(t.left)}
      <Pencil className="absolute -top-1 -right-3 size-3.5 text-brand opacity-60 transition-opacity group-hover:opacity-100 dark:text-glow" aria-hidden />
    </button>
  )
}

/** small hint under the clock in Kustom mode */
export function CustomHint() {
  const t = useFocusTimer()
  if (t.mode !== "custom" || t.active) return null
  return <span className="mt-1 block text-[10px] font-semibold text-brand dark:text-glow">Klik angka untuk ubah durasi</span>
}
