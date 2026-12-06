"use client"

import { useState } from "react"
import { motion } from "motion/react"
import { FileSpreadsheet, FileText, FileType2, Image as ImageIcon, NotebookPen, Presentation, type LucideIcon } from "lucide-react"
import { API_URL } from "@/lib/api"
import { cn } from "@/lib/utils"
import { useCatalog } from "./catalog"
import { type DocType, type Ext, type FileItem } from "./data"

const EXT: Record<Ext, { icon: LucideIcon; tone: string; label: string }> = {
  pdf: { icon: FileText, tone: "rose", label: "PDF" },
  docx: { icon: FileType2, tone: "cobalt", label: "DOCX" },
  pptx: { icon: Presentation, tone: "amber", label: "PPTX" },
  md: { icon: NotebookPen, tone: "emerald", label: "MD" },
  jpg: { icon: ImageIcon, tone: "violet", label: "JPG" },
  xlsx: { icon: FileSpreadsheet, tone: "teal", label: "XLSX" },
}

export function FileIcon({ ext, className }: { ext: Ext; className?: string }) {
  const { icon: Icon, tone } = EXT[ext]
  return (
    <span
      className={cn("relative grid size-10 shrink-0 place-items-center rounded-md", className)}
      style={{ background: `color-mix(in oklab, var(--mk-${tone}) 14%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in oklab, var(--mk-${tone}) 22%, transparent)` }}
    >
      <Icon className="size-[45%]" style={{ color: `var(--mk-${tone})` }} />
    </span>
  )
}
export const extLabel = (e: Ext) => EXT[e].label

export function TypeBadge({ type, className }: { type: DocType; className?: string }) {
  const tone = useCatalog().toneOf(type)
  return (
    <span
      className={cn("inline-flex items-center rounded-[6px] px-1.5 py-0.5 text-[10px] font-bold tracking-wide whitespace-nowrap uppercase", className)}
      style={{
        color: `color-mix(in oklab, var(--mk-${tone}) 75%, var(--text-strong))`,
        background: `color-mix(in oklab, var(--mk-${tone}) 13%, transparent)`,
      }}
    >
      {type}
    </span>
  )
}

export const prettyName = (n: string) => n.replace(/-/g, " ")

/** deterministic pseudo-random widths so the mock document is stable across renders */
function widths(seed: string, n: number) {
  let h = 0
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return Array.from({ length: n }, (_, i) => {
    h = (h * 1103515245 + 12345 + i) >>> 0
    return 55 + (h % 45)
  })
}

function Lines({ seed, n, className }: { seed: string; n: number; className?: string }) {
  return (
    <div className={cn("space-y-[7px]", className)}>
      {widths(seed, n).map((w, i) => (
        <div key={i} className="h-[5px] rounded-full bg-[#0b1530]/12" style={{ width: `${i === n - 1 ? w * 0.55 : w}%` }} />
      ))}
    </div>
  )
}

/** A mock "rendered page" for the in-place preview (WBS: Preview Dokumen). */
export function DocPaper({ file, page, compact = false }: { file: FileItem; page: number; compact?: boolean }) {
  const { subjectOf, toneOf } = useCatalog()
  const subj = subjectOf(file.subject)
  const seed = file.id + page
  const tone = toneOf(file.type)
  const accent = `var(--mk-${tone})`

  if (file.ext === "jpg") {
    return (
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-md bg-[#1b2a52]">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_30%,#38bdf855,transparent_55%),radial-gradient(circle_at_80%_70%,#4f46e555,transparent_50%)]" />
        <div className="absolute inset-6 rounded-sm border-2 border-white/15 p-4 font-serif text-white/80 italic">
          <p className="text-lg">v = v₀ + a·t</p>
          <p className="mt-2 text-lg">s = v₀·t + ½·a·t²</p>
          <p className="mt-2 text-lg">v² = v₀² + 2·a·s</p>
        </div>
      </div>
    )
  }

  return (
    <div
      className={cn(
        "relative mx-auto aspect-[1/1.32] w-full overflow-hidden rounded-[6px] bg-white text-[#0b1530] shadow-[0_20px_50px_-20px_rgba(11,21,48,0.5)] dark:bg-[#e9eef9]",
        compact ? "p-3" : "p-[8%]"
      )}
    >
      <div className="flex items-center justify-between">
        <span className="text-[9px] font-bold tracking-widest uppercase" style={{ color: subj.color }}>
          {subj.name}
        </span>
        <span className="num text-[9px] text-[#0b1530]/50">
          {page}/{file.pages}
        </span>
      </div>
      <div className="mt-2 h-[3px] w-10 rounded-full" style={{ background: accent }} />
      {!compact && (
        <>
          <p className={cn("mt-4 leading-tight font-bold tracking-tight", page === 1 ? "text-xl" : "text-base")}>{page === 1 ? prettyName(file.name) : `Bagian ${page}`}</p>
          <p className="mt-1 text-[10px] text-[#0b1530]/55">{file.type} · Universitas Indonesia</p>
        </>
      )}

      {file.type === "Soal Ujian" || file.type === "Kuis" ? (
        <div className={cn("space-y-4", compact ? "mt-3" : "mt-6")}>
          {[1, 2, 3].map((q) => (
            <div key={q} className="flex gap-2.5">
              <span className="num text-[10px] font-bold">{(page - 1) * 3 + q}.</span>
              <div className="flex-1">
                <Lines seed={seed + q} n={2} />
                {file.type === "Kuis" && !compact && (
                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    {["A", "B", "C", "D"].map((o) => (
                      <div key={o} className="flex items-center gap-1.5">
                        <span className="grid size-3.5 place-items-center rounded-full border border-[#0b1530]/25 text-[7px] font-bold">{o}</span>
                        <div className="h-[4px] w-2/3 rounded-full bg-[#0b1530]/10" />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className={cn(compact ? "mt-3" : "mt-6")}>
          <Lines seed={seed} n={compact ? 4 : 5} />
          {!compact && (
            <div className="my-5 grid grid-cols-3 gap-2 rounded-md border border-[#0b1530]/10 p-3">
              {[0, 1, 2].map((b) => (
                <div key={b} className="rounded-[4px] p-2" style={{ background: `color-mix(in oklab, ${accent} ${12 + b * 6}%, white)` }}>
                  <div className="h-[4px] w-3/4 rounded-full bg-[#0b1530]/25" />
                  <div className="mt-1.5 h-[4px] w-1/2 rounded-full bg-[#0b1530]/15" />
                </div>
              ))}
            </div>
          )}
          {!compact && <Lines seed={seed + "b"} n={4} />}
        </div>
      )}
    </div>
  )
}

/** Real first-page thumbnails exist for PDFs and images (rendered by the backend) and for Office files copied to Drive. */
const hasThumb = (file: FileItem) => !!file.hasContent && (file.ext === "pdf" || file.ext === "jpg" || !!file.driveLink)

/** Small stacked-paper thumbnail for grid view: the file's real first page once it loads, the illustration until then. */
export function PaperThumb({ file }: { file: FileItem }) {
  const [state, setState] = useState<"loading" | "ready" | "none">("loading")
  const real = hasThumb(file) && state !== "none"
  return (
    <div className="relative mx-auto w-[62%] pt-3">
      <motion.div className="absolute inset-x-3 top-0 h-full rounded-[6px] bg-white/50 dark:bg-white/10" style={{ rotate: -4 }} />
      <div className="relative">
        <div className={cn("transition-opacity duration-500", real && state === "ready" && "opacity-0")}>
          <DocPaper file={file} page={1} compact />
        </div>
        {real && (
          // eslint-disable-next-line @next/next/no-img-element -- authenticated API image, not a static asset
          <img
            src={`${API_URL}/api/files/${file.id}/thumbnail`}
            alt=""
            loading="lazy"
            decoding="async"
            onLoad={() => setState("ready")}
            onError={() => setState("none")}
            className={cn(
              "absolute inset-0 size-full rounded-md bg-white object-cover object-top shadow-[0_10px_24px_-12px_rgba(11,21,48,0.45)] ring-1 ring-black/5 transition-[opacity,filter] duration-500",
              state === "ready" ? "opacity-100 blur-0" : "opacity-0 blur-sm"
            )}
          />
        )}
        {real && state === "loading" && <span aria-hidden className="absolute inset-0 animate-pulse rounded-md bg-white/30 dark:bg-white/5" />}
      </div>
    </div>
  )
}
