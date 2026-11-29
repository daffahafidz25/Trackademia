"use client"

import { useRef, useState, type DragEvent } from "react"
import { AnimatePresence, motion } from "motion/react"
import { Check, FileUp, FolderOpen, FolderPlus, Plus, Sparkles, Tag, Trash2, UploadCloud, X } from "lucide-react"
import { EASE } from "@/components/shared/primitives"
import { useToast } from "@/components/shared/toast"
import { useSemester } from "@/components/shared/user"
import Link from "next/link"
import { cn } from "@/lib/utils"
import { useFocusTrap } from "@/hooks/use-focus-trap"
import { AddLabelPanel } from "@/components/shared/add-label-panel"
import { nextTone } from "@/components/shared/courses"
import { toneVar, useCatalog } from "./catalog"
import { formatSize, type DocType, type Ext, type FileItem } from "./data"
import { FileIcon } from "./file-visuals"

type Pending = { key: string; name: string; ext: Ext; sizeKb: number; file?: File }
export type UploadFn = (files: File[], subject: string, type: DocType, onProgress: (pct: number) => void) => Promise<FileItem[]>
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
export function UploadDrawer({ open, onClose, onUpload, inUse }: { open: boolean; onClose: () => void; onUpload: UploadFn; inUse: (subject: string) => boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<Pending[]>([])
  const { subjects, types, subjectOf, addSubject, addType, removeSubject, removeType } = useCatalog()
  const toast = useToast()
  const sem = useSemester()
  // picks fall back to the first available option, so a fresh account (no matkul yet) never points at a ghost key
  const [subjectPick, setSubject] = useState<string>("")
  const [typePick, setType] = useState<DocType>("Materi")
  const subject = subjects.some((s) => s.key === subjectPick) ? subjectPick : (subjects[0]?.key ?? "")
  const type = types.some((t) => t.name === typePick) ? typePick : (types[0]?.name ?? "")
  const [adding, setAdding] = useState<null | "subject" | "type">(null)
  const [drag, setDrag] = useState(false)
  const [phase, setPhase] = useState<"idle" | "uploading" | "done">("idle")
  const [progress, setProgress] = useState<Record<string, number>>({})

  const reset = () => {
    setFiles([])
    setPhase("idle")
    setProgress({})
    setAdding(null)
  }
  const close = () => {
    if (phase === "uploading") return
    onClose()
    setTimeout(reset, 400)
  }
  useFocusTrap(open, ref, close)

  const add = (list: FileList | null) => {
    if (!list) return
    const next = Array.from(list).map((f, i) => ({ key: f.name + f.size + i + Date.now(), name: stripExt(f.name), ext: toExt(f.name), sizeKb: Math.max(1, Math.round(f.size / 1024)), file: f }))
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

  const upload = async () => {
    if (!files.length) return
    setPhase("uploading")
    // "Pakai contoh file" has no real bytes — send a small placeholder so the flow still works end-to-end
    const blobs = files.map((f) => f.file ?? new File([`Contoh file Trackademia: ${f.name}`], `${f.name}.${f.ext}`, { type: "text/plain" }))
    const show = (pct: number) => setProgress(Object.fromEntries(files.map((f, i) => [f.key, pct >= 100 ? 100 : Math.round(pct * (1 - i * 0.06))])))
    try {
      await onUpload(blobs, subject, type, show)
      setProgress(Object.fromEntries(files.map((f) => [f.key, 100])))
      setPhase("done")
      setTimeout(() => {
        onClose()
        setTimeout(reset, 400)
      }, 1100)
    } catch (e) {
      setPhase("idle")
      setProgress({})
      toast({ tone: "info", title: "Upload gagal", desc: e instanceof Error ? e.message : "Coba lagi." })
    }
  }

  const path = ["Academic Tracker", sem.label, subject ? subjectOf(subject).name : "…"]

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
                {subjects.length === 0 && adding !== "subject" && (
                  <p className="mb-2.5 rounded-lg border border-dashed border-line bg-muted/50 p-3 text-xs leading-relaxed text-body">
                    Belum ada mata kuliah. Matkul dari{" "}
                    <Link href="/jadwal" onClick={close} className="font-semibold text-brand hover:underline dark:text-glow">
                      Jadwal Kuliah
                    </Link>{" "}
                    otomatis muncul di sini — atau tambahkan sendiri lewat <b className="text-strong">Matkul baru</b>.
                  </p>
                )}
                <motion.div layout className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Mata kuliah">
                  <AnimatePresence initial={false}>
                    {subjects.map((s) => {
                      const on = subject === s.key
                      const removable = s.custom && !inUse(s.key)
                      return (
                        <motion.div key={s.key} layout initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} transition={{ type: "spring", stiffness: 420, damping: 30 }} className="relative">
                          <motion.button
                            role="radio"
                            aria-checked={on}
                            whileTap={{ scale: 0.95 }}
                            onClick={() => setSubject(s.key)}
                            className={cn("relative flex w-full items-center gap-2 rounded-md border px-2.5 py-2 text-left text-xs font-semibold transition-colors", on ? "text-strong" : "border-line text-body hover:text-strong", removable && "pr-7")}
                            style={on ? { borderColor: s.color, background: `color-mix(in oklab, ${s.color} 12%, transparent)` } : undefined}
                          >
                            <span className="size-2 shrink-0 rounded-full" style={{ background: s.color }} />
                            <span className="truncate" title={s.name}>
                              {s.name}
                            </span>
                          </motion.button>
                          {removable && (
                            <button
                              onClick={() => {
                                removeSubject(s.key)
                                if (on) setSubject("")
                                toast({ tone: "info", title: "Mata kuliah dihapus", desc: `“${s.name}” dihapus dari daftar.` })
                              }}
                              aria-label={`Hapus mata kuliah ${s.name}`}
                              className="absolute top-1/2 right-1.5 grid size-5 -translate-y-1/2 place-items-center rounded-pill text-subtle opacity-70 transition hover:bg-mk-rose/15 hover:text-mk-rose hover:opacity-100"
                            >
                              <X className="size-3" />
                            </button>
                          )}
                        </motion.div>
                      )
                    })}
                  </AnimatePresence>
                  {adding !== "subject" && (
                    <motion.button
                      layout
                      whileTap={{ scale: 0.95 }}
                      onClick={() => setAdding("subject")}
                      className="flex items-center justify-center gap-1.5 rounded-md border border-dashed border-brand/40 px-2.5 py-2 text-xs font-semibold text-brand transition-colors hover:border-brand hover:bg-brand-soft dark:border-glow/40 dark:text-glow"
                    >
                      <Plus className="size-3.5" /> Matkul baru
                    </motion.button>
                  )}
                </motion.div>
                <AnimatePresence initial={false}>
                  {adding === "subject" && (
                    <AddLabelPanel
                      key="add-subject"
                      icon={FolderPlus}
                      title="Tambah mata kuliah"
                      hint="Folder baru otomatis dibuat di Google Drive."
                      placeholder="mis. Sistem Operasi"
                      defaultTone={nextTone(subjects.map((s) => s.color))}
                      onCancel={() => setAdding(null)}
                      onSubmit={(name, tone) => {
                        const r = addSubject(name, tone)
                        if (r.ok) {
                          setSubject(r.value)
                          setAdding(null)
                          toast({ tone: "success", title: "Mata kuliah ditambahkan", desc: `Folder “${name.trim()}” dibuat di Academic Tracker / ${sem.label} saat file pertama disimpan.` })
                        }
                        return r
                      }}
                    />
                  )}
                </AnimatePresence>
              </motion.section>

              {/* 3. tipe */}
              <motion.section variants={step}>
                <StepLabel n={3} label="Tipe dokumen" />
                <motion.div layout className="flex flex-wrap gap-1 rounded-lg bg-muted p-1" role="radiogroup" aria-label="Tipe dokumen">
                  {types.map((t) => {
                    const on = type === t.name
                    return (
                      <motion.div key={t.name} layout initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className="relative flex flex-1">
                        <button role="radio" aria-checked={on} onClick={() => setType(t.name)} className={cn("relative flex flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors", on ? "text-white" : "text-body hover:text-strong", t.custom && "pr-6")}>
                          {on && <motion.span layoutId="upload-type" className="absolute inset-0 rounded-md bg-brand" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
                          {t.custom && <span className="relative size-1.5 rounded-full" style={{ background: on ? "white" : toneVar(t.tone) }} />}
                          <span className="relative">{t.name}</span>
                        </button>
                        {t.custom && (
                          <button
                            onClick={() => {
                              removeType(t.name)
                              if (on) setType("")
                            }}
                            aria-label={`Hapus tipe ${t.name}`}
                            className={cn("absolute top-1/2 right-1 grid size-5 -translate-y-1/2 place-items-center rounded-pill transition", on ? "text-white/80 hover:bg-white/20 hover:text-white" : "text-subtle hover:bg-mk-rose/15 hover:text-mk-rose")}
                          >
                            <X className="size-3" />
                          </button>
                        )}
                      </motion.div>
                    )
                  })}
                  {adding !== "type" && (
                    <motion.button layout whileTap={{ scale: 0.95 }} onClick={() => setAdding("type")} className="flex flex-1 items-center justify-center gap-1 rounded-md border border-dashed border-brand/40 px-2.5 py-2 text-xs font-semibold whitespace-nowrap text-brand hover:bg-brand-soft dark:border-glow/40 dark:text-glow">
                      <Plus className="size-3.5" /> Tipe baru
                    </motion.button>
                  )}
                </motion.div>
                <AnimatePresence initial={false}>
                  {adding === "type" && (
                    <AddLabelPanel
                      key="add-type"
                      icon={Tag}
                      title="Tambah tipe dokumen"
                      hint="Muncul sebagai tab filter & tag di My File."
                      placeholder="mis. Tugas Besar, Praktikum"
                      defaultTone={nextTone(types.map((t) => t.tone))}
                      onCancel={() => setAdding(null)}
                      onSubmit={(name, tone) => {
                        const r = addType(name, tone)
                        if (r.ok) {
                          setType(r.value)
                          setAdding(null)
                          toast({ tone: "success", title: "Tipe dokumen ditambahkan", desc: `Tag #${r.value} siap dipakai.` })
                        }
                        return r
                      }}
                    />
                  )}
                </AnimatePresence>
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
                disabled={!files.length || !subject || !type || phase !== "idle"}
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
