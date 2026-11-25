"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { AnimatePresence, motion } from "motion/react"
import { Check, X, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { EASE } from "./primitives"
import { MAX_NAME, TONES, TONE_LABEL, toneVar, type Tone } from "./courses"

/** Inline "add new" form: name + one of the 8 curated palette colors, with live preview & validation. */
export function AddLabelPanel({
  icon: Icon,
  title,
  hint,
  placeholder,
  defaultTone = "cobalt",
  tones = true,
  onSubmit,
  onCancel,
  children,
}: {
  icon: LucideIcon
  title: string
  hint: string
  placeholder: string
  defaultTone?: Tone
  /** show the 8-color picker (off for labels that inherit a color, e.g. jenis pertemuan) */
  tones?: boolean
  onSubmit: (name: string, tone: Tone) => { ok: boolean; error?: string }
  onCancel: () => void
  /** extra optional fields rendered under the name input */
  children?: ReactNode
}) {
  const [name, setName] = useState("")
  const [tone, setTone] = useState<Tone>(defaultTone)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 120)
    return () => clearTimeout(t)
  }, [])
  const submit = () => {
    const r = onSubmit(name, tone)
    if (!r.ok) {
      setError(r.error ?? "Tidak valid.")
      inputRef.current?.focus()
    }
  }
  const color = toneVar(tone)
  const len = name.trim().length

  return (
    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.35, ease: EASE }} className="overflow-hidden">
      <div
        className="relative mt-2.5 overflow-hidden rounded-lg border p-3.5 transition-colors duration-500"
        style={{
          borderColor: `color-mix(in oklab, ${color} 45%, transparent)`,
          background: `linear-gradient(135deg, color-mix(in oklab, ${color} 10%, var(--bg-surface-solid)), var(--bg-surface-solid) 70%)`,
        }}
      >
        <div className="flex items-start gap-2.5">
          <motion.span
            key={tone}
            initial={{ scale: 0.7, rotate: -10 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 500, damping: 20 }}
            className="grid size-8 shrink-0 place-items-center rounded-md text-white"
            style={{
              background: `linear-gradient(135deg, ${color}, color-mix(in oklab, ${color} 55%, white))`,
            }}
          >
            <Icon className="size-4" />
          </motion.span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-strong">{title}</p>
            <p className="text-[11px] text-subtle">{hint}</p>
          </div>
          <button type="button" onClick={onCancel} aria-label="Batal menambah" className="grid size-7 shrink-0 place-items-center rounded-pill text-subtle hover:bg-muted hover:text-strong">
            <X className="size-3.5" />
          </button>
        </div>

        <div className="relative mt-3">
          <input
            ref={inputRef}
            value={name}
            maxLength={MAX_NAME + 8}
            onChange={(e) => {
              setName(e.target.value)
              setError(null)
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault()
                submit()
              }
              if (e.key === "Escape") {
                e.preventDefault()
                e.stopPropagation()
                onCancel()
              }
            }}
            placeholder={placeholder}
            aria-label={title}
            aria-invalid={!!error}
            className={cn("h-10 w-full rounded-md border bg-[var(--bg-surface-solid)] pr-14 pl-3 text-sm text-strong outline-none placeholder:text-subtle", error ? "border-mk-rose" : "border-line focus:border-brand")}
          />
          <span className={cn("num pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[10px]", len > MAX_NAME ? "text-mk-rose" : "text-subtle")}>
            {len}/{MAX_NAME}
          </span>
        </div>
        <AnimatePresence>
          {error && (
            <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="alert" className="mt-1.5 text-xs font-semibold text-mk-rose">
              {error}
            </motion.p>
          )}
        </AnimatePresence>

        {children}

        {tones && (
          <>
            <p className="mt-3 text-[11px] font-semibold text-subtle">Warna label</p>
            <div className="mt-1.5 flex flex-wrap gap-2" role="radiogroup" aria-label="Warna label">
              {TONES.map((t) => (
                <motion.button
                  type="button"
                  key={t}
                  role="radio"
                  aria-checked={tone === t}
                  aria-label={TONE_LABEL[t]}
                  title={TONE_LABEL[t]}
                  whileTap={{ scale: 0.85 }}
                  whileHover={{ scale: 1.12 }}
                  onClick={() => setTone(t)}
                  className="relative grid size-7 place-items-center rounded-pill"
                  style={{ background: toneVar(t) }}
                >
                  {tone === t && (
                    <motion.span
                      layoutId={`swatch-${title}`}
                      className="absolute -inset-1 rounded-pill border-2"
                      style={{ borderColor: toneVar(t) }}
                      transition={{
                        type: "spring",
                        stiffness: 500,
                        damping: 30,
                      }}
                    />
                  )}
                  {tone === t && <Check className="relative size-3.5 text-white" strokeWidth={3} />}
                </motion.button>
              ))}
            </div>
          </>
        )}

        <div className="mt-3.5 flex items-center gap-2">
          <span className="min-w-0 flex-1">
            <AnimatePresence mode="popLayout">
              {len > 0 && (
                <motion.span
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-pill px-2 py-0.5 text-[11px] font-semibold"
                  style={{
                    color: `color-mix(in oklab, ${color} 72%, var(--text-strong))`,
                    background: `color-mix(in oklab, ${color} 14%, transparent)`,
                  }}
                >
                  <span className="size-1.5 shrink-0 rounded-full" style={{ background: color }} />
                  <span className="truncate">{name.trim()}</span>
                </motion.span>
              )}
            </AnimatePresence>
          </span>
          <button type="button" onClick={onCancel} className="h-9 rounded-pill px-3 text-xs font-semibold text-body hover:text-strong">
            Batal
          </button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={submit}
            disabled={!len}
            className="flex h-9 items-center gap-1.5 rounded-pill px-4 text-xs font-semibold text-white shadow-[0_10px_22px_-10px_rgba(37,99,235,0.9)] transition-opacity disabled:opacity-45"
            style={{
              background: `linear-gradient(135deg, ${color}, color-mix(in oklab, ${color} 60%, #38BDF8))`,
            }}
          >
            <Check className="size-3.5" strokeWidth={3} /> Tambah
          </motion.button>
        </div>
      </div>
    </motion.div>
  )
}
