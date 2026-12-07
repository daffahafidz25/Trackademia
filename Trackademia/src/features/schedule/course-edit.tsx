"use client"

import { useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { Check, ChevronDown, PencilLine } from "lucide-react"
import { EASE } from "@/components/shared/primitives"
import { MAX_NAME, TONES, TONE_LABEL, toneVar, useCourses, type Tone } from "@/components/shared/courses"
import { useToast } from "@/components/shared/toast"
import { cn } from "@/lib/utils"
import { useSchedCatalog } from "./catalog"

const field =
  "h-9 w-full min-w-0 rounded-md border border-line bg-[var(--bg-surface-solid)] px-2.5 text-xs text-strong outline-none placeholder:text-subtle focus:border-brand"

function Input({ label, value, onChange, placeholder, mono, className, inputMode, maxLength = 48 }: { label: string; value: string; onChange: (v: string) => void; placeholder: string; mono?: boolean; className?: string; inputMode?: "numeric"; maxLength?: number }) {
  return (
    <label className={cn("flex flex-col gap-1", className)}>
      <span className="text-[10px] font-semibold text-subtle">{label}</span>
      <input value={value} inputMode={inputMode} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={cn(field, mono && "num")} />
    </label>
  )
}

/** Form to edit one matkul: short name, palette color and the optional academic details. */
export function CourseEditForm({ courseKey, onDone, onSaved }: { courseKey: string; onDone: () => void; onSaved?: (room: string) => void }) {
  const { course, updateCourse } = useSchedCatalog()
  const { courseOf } = useCourses()
  const toast = useToast()
  const c = course(courseKey)
  const [name, setName] = useState(c.short)
  const [tone, setTone] = useState<Tone>(((courseOf(courseKey).tone as Tone) ?? "cobalt") as Tone)
  const [meta, setMeta] = useState({ fullName: c.name === c.short ? "" : c.name, code: c.code, sks: c.sks ? String(c.sks) : "", lecturer: c.lecturer, klass: c.klass, room: c.room })
  const [error, setError] = useState<string | null>(null)
  const color = toneVar(tone)

  const save = () => {
    const r = updateCourse(courseKey, { name, tone, fullName: meta.fullName, code: meta.code, sks: Number(meta.sks) || undefined, lecturer: meta.lecturer, klass: meta.klass, room: meta.room })
    if (!r.ok) return setError(r.error)
    onSaved?.(meta.room.trim())
    toast({ tone: "success", title: "Detail mata kuliah disimpan", desc: "Ikut berubah di Jadwal, Tugas & My File." })
    onDone()
  }

  return (
    <div
      className="rounded-lg border p-3.5 transition-colors duration-500"
      style={{ borderColor: `color-mix(in oklab, ${color} 40%, transparent)`, background: `linear-gradient(135deg, color-mix(in oklab, ${color} 9%, var(--bg-surface-solid)), var(--bg-surface-solid) 70%)` }}
      onKeyDown={(e) => {
        // Enter saves the matkul only — never submits the surrounding jadwal form
        if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") {
          e.preventDefault()
          save()
        }
      }}
    >
      <div className="grid grid-cols-2 gap-2">
        <label className="col-span-2 flex flex-col gap-1">
          <span className="text-[10px] font-semibold text-subtle">Nama singkat</span>
          <input
            value={name}
            maxLength={MAX_NAME + 8}
            onChange={(e) => {
              setName(e.target.value)
              setError(null)
            }}
            aria-invalid={!!error}
            className={cn(field, "h-10 text-sm font-semibold", error && "border-mk-rose")}
          />
        </label>
        <Input className="col-span-2" label="Nama lengkap" placeholder="mis. Sistem Operasi Lanjut" value={meta.fullName} maxLength={120} onChange={(v) => setMeta((m) => ({ ...m, fullName: v }))} />
        <Input label="Kode" placeholder="CSGE602055" value={meta.code} maxLength={32} onChange={(v) => setMeta((m) => ({ ...m, code: v }))} mono />
        <Input label="SKS" placeholder="3" value={meta.sks} onChange={(v) => setMeta((m) => ({ ...m, sks: v.replace(/\D/g, "").slice(0, 1) }))} mono inputMode="numeric" />
        <Input label="Dosen" placeholder="Nama dosen" value={meta.lecturer} maxLength={120} onChange={(v) => setMeta((m) => ({ ...m, lecturer: v }))} />
        <Input label="Kelas" placeholder="Kelas A" value={meta.klass} onChange={(v) => setMeta((m) => ({ ...m, klass: v }))} />
        <Input className="col-span-2" label="Ruang" placeholder="mis. A2.51 (Gedbar)" value={meta.room} maxLength={64} onChange={(v) => setMeta((m) => ({ ...m, room: v }))} />
      </div>

      <p className="mt-3 text-[10px] font-semibold text-subtle">Warna</p>
      <div className="mt-1.5 flex flex-wrap gap-2" role="radiogroup" aria-label="Warna mata kuliah">
        {TONES.map((t) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={tone === t}
            aria-label={TONE_LABEL[t]}
            title={TONE_LABEL[t]}
            onClick={() => setTone(t)}
            className="relative grid size-7 place-items-center rounded-pill transition-transform hover:scale-110"
            style={{ background: toneVar(t) }}
          >
            {tone === t && <Check className="size-3.5 text-white" />}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="mt-2 text-xs font-semibold text-mk-rose">
          {error}
        </p>
      )}
      <div className="mt-3.5 flex items-center justify-end gap-2">
        <button type="button" onClick={onDone} className="h-9 rounded-pill px-3.5 text-xs font-semibold text-body hover:bg-muted">
          Batal
        </button>
        <motion.button type="button" whileTap={{ scale: 0.95 }} onClick={save} className="flex h-9 items-center gap-1.5 rounded-pill px-4 text-xs font-bold text-white shadow-[0_8px_20px_-10px_rgba(37,99,235,0.9)]" style={{ background: `linear-gradient(135deg, ${color}, color-mix(in oklab, ${color} 60%, white))` }}>
          <Check className="size-3.5" /> Simpan detail
        </motion.button>
      </div>
    </div>
  )
}

/** "✎ Edit detail <matkul> ▾" — collapsible editor shown under the matkul picker. */
export function CourseEditAccordion({ courseKey, onSaved }: { courseKey: string; onSaved?: (room: string) => void }) {
  const { course } = useSchedCatalog()
  const [open, setOpen] = useState(false)
  const [shownFor, setShownFor] = useState(courseKey)
  // picking another matkul closes the editor (its fields belong to the previous one)
  if (shownFor !== courseKey) {
    setShownFor(courseKey)
    setOpen(false)
  }
  const c = course(courseKey)
  return (
    <div className="mt-2.5">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="group flex w-full items-center gap-2 rounded-md px-1 py-1.5 text-left text-xs font-semibold text-body transition-colors hover:text-strong"
      >
        <span className="grid size-6 shrink-0 place-items-center rounded-md" style={{ background: `color-mix(in oklab, ${c.color} 14%, transparent)`, color: c.color }}>
          <PencilLine className="size-3.5" />
        </span>
        <span className="min-w-0 flex-1 truncate">
          Edit detail mata kuliah <span className="text-strong">{c.short}</span>
        </span>
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.3, ease: EASE }}>
          <ChevronDown className="size-4 text-subtle" />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key={courseKey} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.35, ease: EASE }} className="overflow-hidden">
            <div className="pt-1.5">
              <CourseEditForm courseKey={courseKey} onDone={() => setOpen(false)} onSaved={onSaved} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
