"use client"

import { useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { ChevronLeft, ChevronRight, Download, ExternalLink, Eye, Link2, Minus, Plus, Tag, UploadCloud, X } from "lucide-react"
import { EASE } from "@/components/shared/primitives"
import { CourseChip, useCatalog } from "./catalog"
import { FileContent, previewKind, zoomable } from "./file-content"
import { cn } from "@/lib/utils"
import { useFocusTrap } from "@/hooks/use-focus-trap"
import { DEMO_SEMESTER, formatSize, type DocType, type FileItem } from "./data"
import { DocPaper, FileIcon, TypeBadge, extLabel, prettyName } from "./file-visuals"

type Props = {
  file: FileItem | null
  onRetag: (id: string, type: DocType) => void
  onAction: (label: string) => void
}

function PreviewBody({ file, onRetag, onAction, onClose }: Props & { file: FileItem; onClose?: () => void }) {
  const [page, setPage] = useState(1)
  const [zoom, setZoom] = useState(1)
  const [retag, setRetag] = useState(false)
  const { subjectOf, types } = useCatalog()
  const maxPage = Math.min(file.pages, 99)
  // real uploads show their actual content; demo rows (no bytes) keep the illustrated mock page
  const kind = previewKind(file)
  const real = kind !== "none" || !!file.hasContent
  const download = () => onAction("Mengunduh " + file.name + "." + file.ext)

  return (
    <div className="flex h-full flex-col">
      {/* header */}
      <div className="flex items-start gap-3 border-b border-line p-4">
        <FileIcon ext={file.ext} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-bold text-strong" title={prettyName(file.name)}>
            {prettyName(file.name)}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <CourseChip s={file.subject} />
            <TypeBadge type={file.type} />
            <span className="num text-[11px] text-subtle">
              {extLabel(file.ext)} · {formatSize(file.sizeKb)}
            </span>
          </div>
        </div>
        {onClose && (
          <motion.button whileTap={{ scale: 0.88 }} onClick={onClose} aria-label="Tutup pratinjau" className="grid size-9 shrink-0 place-items-center rounded-pill border border-line text-strong hover:bg-muted">
            <X className="size-4" />
          </motion.button>
        )}
      </div>

      {/* viewer */}
      <div className="relative min-h-0 flex-1 overflow-auto bg-[color-mix(in_oklab,var(--muted),transparent_20%)] p-5">
        {(!real || zoomable(kind)) && (
          <div className="sticky top-0 z-10 mx-auto mb-4 flex w-fit items-center gap-1 rounded-pill border border-line bg-[var(--bg-surface-solid)] p-1 shadow-[var(--shadow-glass)]">
            {!real && (
              <>
                <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Halaman sebelumnya" className="grid size-7 place-items-center rounded-pill text-body hover:bg-muted disabled:opacity-30">
                  <ChevronLeft className="size-4" />
                </button>
                <span className="num min-w-[4.5rem] text-center text-xs font-semibold text-strong">
                  {page} / {file.pages}
                </span>
                <button
                  disabled={page >= maxPage}
                  onClick={() => setPage((p) => p + 1)}
                  aria-label="Halaman berikutnya"
                  className="grid size-7 place-items-center rounded-pill text-body hover:bg-muted disabled:opacity-30"
                >
                  <ChevronRight className="size-4" />
                </button>
                <span className="mx-1 h-4 w-px bg-line" />
              </>
            )}
            <button onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.1).toFixed(1)))} aria-label="Perkecil" className="grid size-7 place-items-center rounded-pill text-body hover:bg-muted">
              <Minus className="size-3.5" />
            </button>
            <span className="num w-10 text-center text-xs text-subtle">{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom((z) => Math.min(1.4, +(z + 0.1).toFixed(1)))} aria-label="Perbesar" className="grid size-7 place-items-center rounded-pill text-body hover:bg-muted">
              <Plus className="size-3.5" />
            </button>
          </div>
        )}
        {real ? (
          <FileContent file={file} zoom={zoom} onDownload={download} />
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={file.id + page}
              initial={{ opacity: 0, y: 14, rotateX: 8, filter: "blur(6px)" }}
              animate={{ opacity: 1, y: 0, rotateX: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -10, filter: "blur(6px)" }}
              transition={{ duration: 0.45, ease: EASE }}
              style={{ transformPerspective: 900 }}
              className="mx-auto max-w-[340px]"
            >
              <motion.div animate={{ scale: zoom }} transition={{ type: "spring", stiffness: 260, damping: 26 }} style={{ transformOrigin: "top center" }}>
                <DocPaper file={file} page={page} />
              </motion.div>
            </motion.div>
          </AnimatePresence>
        )}
      </div>

      {/* meta */}
      <div className="space-y-4 border-t border-line p-4">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
          <div>
            <dt className="text-subtle">Lokasi</dt>
            <dd className="mt-0.5 truncate font-semibold text-strong" title={`Academic Tracker / ${file.semester ?? DEMO_SEMESTER} / ${subjectOf(file.subject).name}`}>
              …/{file.semester ?? DEMO_SEMESTER}/{subjectOf(file.subject).name}
            </dd>
          </div>
          <div>
            <dt className="text-subtle">Diperbarui</dt>
            <dd className="mt-0.5 font-semibold text-strong">{file.updated}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-subtle">Sumber</dt>
            <dd className="mt-1 flex items-center gap-2 font-semibold text-strong">
              {file.source.kind === "tugas" ? (
                <>
                  <span className="grid size-6 place-items-center rounded-[6px] bg-mk-sky/15 text-mk-sky">
                    <Link2 className="size-3.5" />
                  </span>
                  <span className="truncate">Lampiran tugas · {file.source.task}</span>
                </>
              ) : (
                <>
                  <span className="grid size-6 place-items-center rounded-[6px] bg-brand-soft text-brand dark:text-glow">
                    <UploadCloud className="size-3.5" />
                  </span>
                  Upload manual
                </>
              )}
            </dd>
          </div>
        </dl>

        <div>
          <button onClick={() => setRetag((r) => !r)} aria-expanded={retag} className="flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline dark:text-glow">
            <Tag className="size-3.5" /> Ubah tipe dokumen
          </button>
          <AnimatePresence initial={false}>
            {retag && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: EASE }} className="overflow-hidden">
                <div className="flex flex-wrap gap-1.5 pt-2.5">
                  {types.map(({ name: t }) => (
                    <motion.button
                      key={t}
                      whileTap={{ scale: 0.92 }}
                      onClick={() => onRetag(file.id, t)}
                      className={cn(
                        "rounded-pill border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                        t === file.type ? "border-brand bg-brand text-white" : "border-line text-body hover:border-brand/40 hover:text-strong",
                      )}
                    >
                      {t}
                    </motion.button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="flex gap-2">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => onAction("Membuka di Google Drive")}
            className="flex h-10 flex-1 items-center justify-center gap-2 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] text-sm font-semibold text-white shadow-[0_10px_24px_-10px_rgba(37,99,235,0.9)]"
          >
            <ExternalLink className="size-4" /> Buka di Drive
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => onAction("Mengunduh " + file.name + "." + file.ext)}
            aria-label="Unduh"
            className="grid size-10 place-items-center rounded-pill border border-line text-strong hover:bg-brand-soft"
          >
            <Download className="size-4" />
          </motion.button>
        </div>
      </div>
    </div>
  )
}

/** Split-view panel (≥ xl). */
export function PreviewPanel(props: Props) {
  return (
    <div className="surface sticky top-[5.5rem] h-[calc(100vh-7rem)] overflow-hidden rounded-xl">
      <AnimatePresence mode="wait">
        {props.file ? (
          <motion.div key={props.file.id} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} transition={{ duration: 0.35, ease: EASE }} className="h-full">
            <PreviewBody {...props} file={props.file} />
          </motion.div>
        ) : (
          <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="grid h-full place-items-center p-8 text-center">
            <div>
              <motion.div
                animate={{ y: [0, -8, 0] }}
                transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
                className="mx-auto grid size-16 place-items-center rounded-xl bg-brand-soft text-brand dark:text-glow"
              >
                <Eye className="size-7" />
              </motion.div>
              <p className="mt-4 font-bold text-strong">Pilih file untuk pratinjau</p>
              <p className="mt-1 text-sm text-subtle">Isi dokumen tampil langsung di sini — tanpa membuka tab baru.</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** Slide-over drawer (< xl) with focus trap. */
export function PreviewDrawer({ open, onClose, ...props }: Props & { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useFocusTrap(open, ref, onClose)
  return (
    <AnimatePresence>
      {open && props.file && (
        <div className="fixed inset-0 z-[70] xl:hidden" role="dialog" aria-modal="true" aria-label={`Pratinjau ${prettyName(props.file.name)}`}>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="absolute inset-0 bg-[#040711]/55 backdrop-blur-sm" />
          <motion.div
            ref={ref}
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 300, damping: 34 }}
            className="surface absolute inset-y-0 right-0 w-full max-w-md overflow-hidden sm:inset-y-3 sm:right-3 sm:rounded-xl"
          >
            <PreviewBody {...props} file={props.file} onClose={onClose} />
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
