"use client"

import { useEffect, useRef, useState } from "react"
import { motion } from "motion/react"
import { AlertTriangle, Download, FileX2, Loader2 } from "lucide-react"
import { API_URL } from "@/lib/api"
import { cn } from "@/lib/utils"
import type { FileItem } from "./data"

/** How a stored file can be shown inside Trackademia. */
export type PreviewKind = "pdf" | "image" | "text" | "docx" | "drive" | "none"

export function previewKind(file: FileItem): PreviewKind {
  if (!file.hasContent) return "none"
  if (file.ext === "pdf") return "pdf"
  if (file.ext === "jpg") return "image"
  if (file.ext === "md") return "text"
  if (file.ext === "docx") return "docx"
  // pptx / xlsx: no faithful in-browser renderer — use Google Drive's own viewer when the file is in Drive
  return driveId(file) ? "drive" : "none"
}

/** zoom only makes sense for content we render ourselves */
export const zoomable = (k: PreviewKind) => k === "image" || k === "text" || k === "docx"

const contentUrl = (file: FileItem) => `${API_URL}/api/files/${file.id}/content?inline=true`
const driveId = (file: FileItem) => file.driveLink?.match(/\/d\/([^/]+)/)?.[1] ?? null

/** Real preview of the uploaded file (WBS: Preview Dokumen — "klik file untuk melihat isinya langsung di layar"). */
export function FileContent({ file, zoom, onDownload }: { file: FileItem; zoom: number; onDownload: () => void }) {
  const kind = previewKind(file)

  if (kind === "pdf")
    return <iframe key={file.id} src={`${contentUrl(file)}#view=FitH`} title={`Pratinjau ${file.name}`} className="h-[min(72vh,760px)] w-full rounded-md border border-line bg-white" />

  if (kind === "drive")
    return (
      <div className="space-y-2">
        <iframe key={file.id} src={`https://drive.google.com/file/d/${driveId(file)}/preview`} title={`Pratinjau ${file.name}`} allow="autoplay" className="h-[min(72vh,760px)] w-full rounded-md border border-line bg-white" />
        <p className="text-center text-[11px] text-subtle">Pratinjau dari Google Drive — pastikan kamu login ke akun Google yang terhubung.</p>
      </div>
    )

  if (kind === "image")
    return (
      <Zoom zoom={zoom}>
        {/* eslint-disable-next-line @next/next/no-img-element -- authenticated API file, not a static asset */}
        <img key={file.id} src={contentUrl(file)} alt={file.name} className="mx-auto max-w-full rounded-md shadow-[var(--shadow-glass)]" />
      </Zoom>
    )

  if (kind === "text") return <TextContent file={file} zoom={zoom} onDownload={onDownload} />
  if (kind === "docx") return <DocxContent file={file} zoom={zoom} onDownload={onDownload} />

  return (
    <Message
      icon={FileX2}
      title={`Pratinjau .${file.ext} belum tersedia`}
      desc={file.ext === "pptx" || file.ext === "xlsx" ? "Hubungkan Google Drive lalu sinkron — file PowerPoint/Excel dipratinjau lewat Google Drive." : "Unduh file untuk membukanya."}
      onDownload={onDownload}
    />
  )
}

function Zoom({ zoom, children }: { zoom: number; children: React.ReactNode }) {
  return (
    <motion.div animate={{ scale: zoom }} transition={{ type: "spring", stiffness: 260, damping: 26 }} style={{ transformOrigin: "top center" }}>
      {children}
    </motion.div>
  )
}

function useFileBlob(file: FileItem) {
  const [state, setState] = useState<{ id: string; blob?: Blob; error?: string } | null>(null)
  useEffect(() => {
    let cancelled = false
    fetch(contentUrl(file), { credentials: "include" })
      .then(async (r) => {
        if (!r.ok) throw new Error(r.status === 404 ? "Isi file tidak ditemukan di server." : `Gagal memuat (${r.status}).`)
        return r.blob()
      })
      .then((blob) => !cancelled && setState({ id: file.id, blob }))
      .catch((e: Error) => !cancelled && setState({ id: file.id, error: e.message || "Gagal memuat pratinjau." }))
    return () => {
      cancelled = true
    }
  }, [file])
  return state?.id === file.id ? state : null
}

function TextContent({ file, zoom, onDownload }: { file: FileItem; zoom: number; onDownload: () => void }) {
  const state = useFileBlob(file)
  const [text, setText] = useState<{ id: string; value: string } | null>(null)
  useEffect(() => {
    if (!state?.blob) return
    let cancelled = false
    state.blob.text().then((value) => !cancelled && setText({ id: file.id, value }))
    return () => {
      cancelled = true
    }
  }, [state, file.id])
  if (state?.error) return <Message icon={AlertTriangle} title="Gagal memuat pratinjau" desc={state.error} onDownload={onDownload} />
  if (!text || text.id !== file.id) return <Loading />
  return (
    <Zoom zoom={zoom}>
      <pre className="mx-auto max-w-full overflow-x-auto rounded-md bg-white p-5 font-sans text-[13px] leading-relaxed whitespace-pre-wrap text-[#0b1530] shadow-[var(--shadow-glass)]">{text.value || "(file kosong)"}</pre>
    </Zoom>
  )
}

function DocxContent({ file, zoom, onDownload }: { file: FileItem; zoom: number; onDownload: () => void }) {
  const state = useFileBlob(file)
  const box = useRef<HTMLDivElement>(null)
  const [rendered, setRendered] = useState<{ id: string; error?: string } | null>(null)

  useEffect(() => {
    if (!state?.blob || !box.current) return
    let cancelled = false
    const el = box.current
    el.innerHTML = ""
    import("docx-preview")
      .then(({ renderAsync }) =>
        renderAsync(state.blob!, el, undefined, {
          className: "docx",
          inWrapper: true,
          ignoreWidth: true, // fit the side panel instead of a fixed A4 width
          ignoreHeight: true,
          breakPages: true,
          renderHeaders: true,
          renderFooters: true,
          useBase64URL: true,
        })
      )
      .then(() => !cancelled && setRendered({ id: file.id }))
      .catch(() => !cancelled && setRendered({ id: file.id, error: "Dokumen ini tidak bisa dirender di browser." }))
    return () => {
      cancelled = true
    }
  }, [state, file.id])

  if (state?.error) return <Message icon={AlertTriangle} title="Gagal memuat pratinjau" desc={state.error} onDownload={onDownload} />
  const ready = rendered?.id === file.id
  if (ready && rendered.error) return <Message icon={AlertTriangle} title="Gagal merender dokumen" desc={rendered.error} onDownload={onDownload} />
  return (
    <>
      {!ready && <Loading />}
      <Zoom zoom={zoom}>
        <div ref={box} className={cn("docx-host overflow-hidden rounded-md text-[#0b1530]", !ready && "hidden")} />
      </Zoom>
    </>
  )
}

function Loading() {
  return (
    <div className="grid h-60 place-items-center rounded-md bg-white/60 text-subtle dark:bg-white/5">
      <span className="flex items-center gap-2 text-xs font-semibold">
        <Loader2 className="size-4 animate-spin" /> Memuat isi file…
      </span>
    </div>
  )
}

function Message({ icon: Icon, title, desc, onDownload }: { icon: typeof FileX2; title: string; desc: string; onDownload: () => void }) {
  return (
    <div className="grid place-items-center rounded-lg border border-dashed border-line px-6 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-xl bg-brand-soft text-brand dark:text-glow">
        <Icon className="size-6" />
      </span>
      <p className="mt-3 text-sm font-bold text-strong">{title}</p>
      <p className="mt-1 max-w-xs text-xs leading-relaxed text-body">{desc}</p>
      <button type="button" onClick={onDownload} className="mt-4 flex items-center gap-1.5 rounded-pill border border-line px-3.5 py-1.5 text-xs font-semibold text-strong hover:bg-brand-soft">
        <Download className="size-3.5" /> Unduh file
      </button>
    </div>
  )
}

