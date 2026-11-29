"use client"

import { useRef, useState, type DragEvent } from "react"
import { AnimatePresence, motion } from "motion/react"
import { Check, FileUp, FolderOpen, Sparkles, Trash2, UploadCloud, X } from "lucide-react"
import { EASE, SUBJECTS, type SubjectKey } from "@/components/shared/primitives"
import { cn } from "@/lib/utils"
import { useFocusTrap } from "@/hooks/use-focus-trap"
import { DOC_TYPES, SEMESTER, formatSize, type DocType, type Ext, type FileItem } from "./data"
import { FileIcon } from "./file-visuals"

type Pending = { key: string; name: string; ext: Ext; sizeKb: number }
const EXTS: Ext[] = ["pdf", "docx", "pptx", "md", "jpg", "xlsx"]
const toExt = (n: string): Ext => {
  const e = n.split(".").pop()?.toLowerCase() ?? ""
  if (e === "jpeg" || e === "png") return "jpg"
  if (e === "doc") return "docx"
  if (e === "ppt") return "pptx"
  if (e === "xls" || e === "csv") return "xlsx"
  if (e === "txt") return "md"
  return (EXTS as string[]).includes(e) ? (e as Ext) : "pdf"
}
const stripExt = (n: string) => n.replace(/\.[^.]+$/, "").replace(/\s+/g, "-")

/**
 * Slide-over upload drawer (WBS: Klasifikasi & Tagging File Mandiri):
 * pilih file → pilih Mata Kuliah → pilih Tipe Dokumen → Upload.
 */
export function UploadDrawer({ open, onClose, onUploaded }: { open: boolean; onClose: () => void; onUploaded: (files: FileItem[]) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<Pending[]>([])
  const [subject, setSubject] = useState<SubjectKey>("basdat")
  const [type, setType] = useState<DocType>("Materi")
  const [drag, setDrag] = useState(false)
  const [phase, setPhase] = useState<"idle" | "uploading" | "done">("idle")
  const [progress, setProgress] = useState<Record<string, number>>({})

  const reset = () => {
    setFiles([])
    setPhase("idle")
    setProgress({})
  }
  const close = () => {
    if (phase === "uploading") return
    onClose()
    setTimeout(reset, 400)
  }
  useFocusTrap(open, ref, close)

  const add = (list: FileList | null) => {
    if (!list) return
    const next = Array.from(list).map((f, i) => ({ key: f.name + f.size + i + Date.now(), name: stripExt(f.name), ext: toExt(f.name), sizeKb: Math.max(1, Math.round(f.size / 1024)) }))
    setFiles((s) => [...s, ...next].slice(0, 6))
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDrag(false)
    add(e.dataTransfer.files)
  }
  const fillSample = () =>
    setFiles([
      { key: "s1", name: "Slide-Pertemuan-9-Transaksi", ext: "pptx", sizeKb: 4210 },
      { key: "s2", name: "Catatan-Kelas-Indexing", ext: "md", sizeKb: 32 },
    ])

  const upload = () => {
    if (!files.length) return
    setPhase("uploading")
    const start = performance.now()
    const dur = files.map((_, i) => 1300 + i * 450)
    const tick = () => {
      const t = performance.now() - start
      const p: Record<string, number> = {}
      files.forEach((f, i) => (p[f.key] = Math.min(100, Math.round((1 - Math.pow(1 - Math.min(t / dur[i], 1), 3)) * 100))))
      setProgress(p)
      if (t < Math.max(...dur)) requestAnimationFrame(tick)
      else {
        setPhase("done")
        const ts = 200 + Math.random()
        onUploaded(
          files.map((f, i) => ({
            id: "u" + f.key,
            name: f.name,
            ext: f.ext,
            subject,
            type,
            sizeKb: f.sizeKb,
            updated: "Baru saja",
            ts: ts + i,
            pages: f.ext === "jpg" ? 1 : 3 + (f.sizeKb % 20),
            source: { kind: "upload" as const },
            fresh: true,
          }))
        )
        setTimeout(() => {
          onClose()
          setTimeout(reset, 400)
        }, 1100)
      }
    }
    requestAnimationFrame(tick)
  }

  const path = ["Academic Tracker", SEMESTER, SUBJECTS[subject].name]

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-labelledby="upload-title">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close} className="absolute inset-0 bg-[#040711]/55 backdrop-blur-sm" />
          <motion.div
            ref={ref}
            initial={{ x: "100%", opacity: 0.6 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "100%", opacity: 0.6 }}
            transition={{ type: "spring", stiffness: 300, damping: 34 }}
            className="surface absolute inset-y-0 right-0 flex w-full max-w-lg flex-col overflow-hidden sm:inset-y-3 sm:right-3 sm:rounded-xl"
          >
            <div className="flex items-center justify-between border-b border-line p-5">
              <div>
                <h2 id="upload-title" className="text-lg font-bold tracking-tight text-strong">
                  Upload File
                </h2>
                <p className="text-xs text-subtle">Tag matkul & tipe dokumen — Trackademia yang menaruhnya di folder yang tepat.</p>
              </div>
              <motion.button whileTap={{ scale: 0.88 }} onClick={close} aria-label="Tutup" className="grid size-9 place-items-center rounded-pill border border-line text-strong hover:bg-muted">
                <X className="size-4" />
              </motion.button>
            </div>

            <motion.div className="flex-1 space-y-6 overflow-y-auto p-5" initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.07, delayChildren: 0.15 } } }}>
              {/* 1. dropzone */}
              <motion.section variants={step}>
                <StepLabel n={1} label="Pilih file" />
                <motion.div
                  onDragOver={(e) => {
                    e.preventDefault()
                    setDrag(true)
                  }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={onDrop}
                  animate={drag ? { scale: 1.02 } : { scale: 1 }}
                  className={cn(
                    "relative overflow-hidden rounded-lg border-2 border-dashed p-6 text-center transition-colors",
                    drag ? "border-glow bg-brand-soft" : "border-line hover:border-brand/40"
                  )}
                >
                  {drag && <motion.div layoutId="drop-glow" className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,color-mix(in_oklab,var(--brand-glow)_25%,transparent),transparent_70%)]" />}
                  <motion.div animate={drag ? { y: -6, scale: 1.1 } : { y: [0, -5, 0] }} transition={drag ? { type: "spring" } : { repeat: Infinity, duration: 2.6, ease: "easeInOut" }} className="mx-auto grid size-14 place-items-center rounded-xl bg-[linear-gradient(135deg,#1D4ED8,#38BDF8)] text-white shadow-[0_12px_30px_-10px_rgba(37,99,235,0.8)]">
                    <UploadCloud className="size-6" />
                  </motion.div>
                  <p className="mt-3 text-sm font-semibold text-strong">{drag ? "Lepaskan untuk menambahkan" : "Tarik & lepas file di sini"}</p>
                  <p className="mt-1 text-xs text-subtle">PDF, DOCX, PPTX, gambar, atau catatan · maks 6 file</p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <button onClick={() => inputRef.current?.click()} className="rounded-pill border border-line bg-[var(--bg-surface-solid)] px-3.5 py-1.5 text-xs font-semibold text-strong hover:border-brand/40">
                      Pilih dari perangkat
                    </button>
                    <button onClick={fillSample} className="inline-flex items-center gap-1 rounded-pill px-3 py-1.5 text-xs font-semibold text-brand hover:bg-brand-soft dark:text-glow">
                      <Sparkles className="size-3.5" /> Pakai contoh file
                    </button>
                  </div>
                  <input ref={inputRef} type="file" multiple hidden accept=".pdf,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg,.md,.txt,.xls,.xlsx,.csv" onChange={(e) => add(e.target.files)} />
                </motion.div>

                <ul className="mt-3 space-y-2">
                  <AnimatePresence initial={false}>
                    {files.map((f) => {
                      const p = progress[f.key] ?? 0
                      return (
                        <motion.li key={f.key} layout initial={{ opacity: 0, y: -8, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 30 }} className="flex items-center gap-3 rounded-md border border-line p-2.5">
                          <FileIcon ext={f.ext} className="size-9" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="truncate text-[13px] font-semibold text-strong">{f.name.replace(/-/g, " ")}</p>
                              <span className="num shrink-0 text-[11px] text-subtle">{phase === "idle" ? formatSize(f.sizeKb) : `${p}%`}</span>
                            </div>
                            {phase !== "idle" && (
                              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-line">
                                <div className="h-full rounded-full bg-[linear-gradient(90deg,#2563EB,#38BDF8)]" style={{ width: `${p}%` }} />
                              </div>
                            )}
                          </div>
                          {phase === "idle" ? (
                            <button onClick={() => setFiles((s) => s.filter((x) => x.key !== f.key))} aria-label={`Hapus ${f.name}`} className="grid size-8 place-items-center rounded-pill text-subtle hover:bg-muted hover:text-mk-rose">
                              <Trash2 className="size-4" />
                            </button>
                          ) : p === 100 ? (
                            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="grid size-7 place-items-center rounded-pill bg-mk-emerald text-white">
                              <Check className="size-4" strokeWidth={3} />
                            </motion.span>
                          ) : null}
                        </motion.li>
                      )
                    })}
                  </AnimatePresence>
                </ul>
              </motion.section>

              {/* 2. matkul */}
              <motion.section variants={step}>
                <StepLabel n={2} label="Mata kuliah" />
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Mata kuliah">
                  {(Object.keys(SUBJECTS) as SubjectKey[]).map((k) => {
                    const s = SUBJECTS[k]
                    const on = subject === k
                    return (
                      <motion.button
                        key={k}
                        role="radio"
                        aria-checked={on}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => setSubject(k)}
                        className={cn("relative flex items-center gap-2 rounded-md border px-2.5 py-2 text-left text-xs font-semibold transition-colors", on ? "text-strong" : "border-line text-body hover:text-strong")}
                        style={on ? { borderColor: s.color, background: `color-mix(in oklab, ${s.color} 12%, transparent)` } : undefined}
                      >
                        <span className="size-2 shrink-0 rounded-full" style={{ background: s.color }} />
                        <span className="truncate">{s.name}</span>
                      </motion.button>
                    )
                  })}
                </div>
              </motion.section>

              {/* 3. tipe */}
              <motion.section variants={step}>
                <StepLabel n={3} label="Tipe dokumen" />
                <div className="flex flex-wrap gap-1 rounded-lg bg-muted p-1" role="radiogroup" aria-label="Tipe dokumen">
                  {DOC_TYPES.map((t) => (
                    <button key={t} role="radio" aria-checked={type === t} onClick={() => setType(t)} className={cn("relative flex-1 rounded-md px-2.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors", type === t ? "text-white" : "text-body hover:text-strong")}>
                      {type === t && <motion.span layoutId="upload-type" className="absolute inset-0 rounded-md bg-brand" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
                      <span className="relative">{t}</span>
                    </button>
                  ))}
                </div>
              </motion.section>

              {/* destination */}
              <motion.section variants={step} className="rounded-lg border border-line bg-muted/60 p-4">
                <p className="text-[11px] font-bold tracking-wider text-subtle uppercase">Akan disimpan di Google Drive</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[13px]">
                  <FolderOpen className="size-4 text-brand dark:text-glow" />
                  {path.map((p, i) => (
                    <span key={i} className="flex items-center gap-1.5">
                      {i > 0 && <span className="text-subtle">/</span>}
                      <AnimatePresence mode="wait">
                        <motion.span key={p} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className={cn("font-semibold", i === path.length - 1 ? "text-strong" : "text-body")}>
                          {p}
                        </motion.span>
                      </AnimatePresence>
                    </span>
                  ))}
                  <span className="text-subtle">·</span>
                  <AnimatePresence mode="wait">
                    <motion.span key={type} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="rounded-[6px] bg-brand-soft px-1.5 py-0.5 text-[11px] font-bold text-brand dark:text-glow">
                      #{type}
                    </motion.span>
                  </AnimatePresence>
                </div>
              </motion.section>
            </motion.div>

            <div className="flex items-center gap-3 border-t border-line p-5">
              <p className="num flex-1 text-xs text-subtle">{files.length ? `${files.length} file dipilih` : "Belum ada file"}</p>
              <button onClick={close} className="h-11 rounded-pill px-4 text-sm font-semibold text-body hover:text-strong">
                Batal
              </button>
              <motion.button
                whileHover={files.length && phase === "idle" ? { scale: 1.03 } : {}}
                whileTap={files.length && phase === "idle" ? { scale: 0.95 } : {}}
                disabled={!files.length || phase !== "idle"}
                onClick={upload}
                className="relative flex h-11 min-w-36 items-center justify-center gap-2 overflow-hidden rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] px-5 text-sm font-semibold text-white shadow-[0_12px_28px_-10px_rgba(37,99,235,0.9)] disabled:opacity-50"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span key={phase} initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -16, opacity: 0 }} transition={{ duration: 0.25 }} className="flex items-center gap-2">
                    {phase === "idle" && (
                      <>
                        <FileUp className="size-4" /> Upload
                      </>
                    )}
                    {phase === "uploading" && (
                      <>
                        <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.9, ease: "linear" }} className="size-4 rounded-full border-2 border-white/40 border-t-white" /> Mengunggah…
                      </>
                    )}
                    {phase === "done" && (
                      <>
                        <Check className="size-4" strokeWidth={3} /> Tersimpan!
                      </>
                    )}
                  </motion.span>
                </AnimatePresence>
              </motion.button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}

const step = {
  hidden: { opacity: 0, y: 16, filter: "blur(6px)" },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.6, ease: EASE } },
}

function StepLabel({ n, label }: { n: number; label: string }) {
  return (
    <p className="mb-2.5 flex items-center gap-2 text-sm font-bold text-strong">
      <span className="num grid size-5 place-items-center rounded-pill bg-brand text-[10px] text-white">{n}</span>
      {label}
    </p>
  )
}
