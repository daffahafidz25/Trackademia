"use client"

import { useMemo, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { CornerDownLeft, FolderOpen, Search } from "lucide-react"
import { SUBJECTS, type SubjectKey } from "@/components/shared/primitives"
import { cn } from "@/lib/utils"
import { useFocusTrap } from "@/hooks/use-focus-trap"
import type { FileItem } from "./data"
import { FileIcon, TypeBadge, prettyName } from "./file-visuals"

type Result = { kind: "file"; file: FileItem } | { kind: "subject"; key: SubjectKey; count: number }

/** Command Modal (Design Brief §1.3) — search across files & subject folders without leaving the page. */
export function CommandModal({
  open,
  onClose,
  files,
  onPickFile,
  onPickSubject,
}: {
  open: boolean
  onClose: () => void
  files: FileItem[]
  onPickFile: (f: FileItem) => void
  onPickSubject: (s: SubjectKey) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [q, setQ] = useState("")
  const [idx, setIdx] = useState(0)
  const close = () => {
    onClose()
    setQ("")
    setIdx(0)
  }
  useFocusTrap(open, ref, close)

  const results = useMemo<Result[]>(() => {
    const term = q.trim().toLowerCase()
    const subj = (Object.keys(SUBJECTS) as SubjectKey[])
      .filter((k) => !term || SUBJECTS[k].name.toLowerCase().includes(term))
      .map((k) => ({ kind: "subject" as const, key: k, count: files.filter((f) => f.subject === k).length }))
    const fs = files
      .filter((f) => !term || prettyName(f.name).toLowerCase().includes(term) || f.type.toLowerCase().includes(term) || SUBJECTS[f.subject].name.toLowerCase().includes(term))
      .sort((a, b) => b.ts - a.ts)
      .slice(0, 7)
      .map((file) => ({ kind: "file" as const, file }))
    return [...fs, ...subj.slice(0, term ? 4 : 3)]
  }, [q, files])

  const choose = (r: Result) => {
    if (r.kind === "file") onPickFile(r.file)
    else onPickSubject(r.key)
    close()
  }

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-start justify-center px-3 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Cari file">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close} className="absolute inset-0 bg-[#040711]/55 backdrop-blur-sm" />
          <motion.div
            ref={ref}
            initial={{ opacity: 0, y: -20, scale: 0.96, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -10, scale: 0.97, filter: "blur(6px)" }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            className="surface relative w-full max-w-xl overflow-hidden rounded-xl"
          >
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search className="size-5 text-subtle" />
              <input
                data-autofocus
                value={q}
                onChange={(e) => {
                  setQ(e.target.value)
                  setIdx(0)
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault()
                    setIdx((i) => Math.min(i + 1, results.length - 1))
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault()
                    setIdx((i) => Math.max(i - 1, 0))
                  } else if (e.key === "Enter" && results[idx]) {
                    e.preventDefault()
                    choose(results[idx])
                  }
                }}
                placeholder="Cari file, tipe dokumen, atau mata kuliah…"
                aria-label="Kata kunci pencarian"
                aria-activedescendant={results[idx] ? `cmd-${idx}` : undefined}
                className="h-14 flex-1 bg-transparent text-[15px] text-strong outline-none placeholder:text-subtle"
              />
              <kbd className="rounded-[6px] border border-line bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-body">Esc</kbd>
            </div>
            <ul role="listbox" className="max-h-[52vh] overflow-y-auto p-2">
              {results.length === 0 && <li className="px-3 py-10 text-center text-sm text-subtle">Tidak ada hasil untuk “{q}”.</li>}
              {results.map((r, i) => {
                const active = i === idx
                const header = i === 0 && r.kind === "file" ? "File" : r.kind === "subject" && (i === 0 || results[i - 1].kind === "file") ? "Folder mata kuliah" : null
                return (
                  <li key={r.kind === "file" ? r.file.id : r.key} id={`cmd-${i}`} role="option" aria-selected={active}>
                    {header && <p className="px-3 pt-2 pb-1.5 text-[10px] font-bold tracking-[0.14em] text-subtle uppercase">{header}</p>}
                    <button onMouseMove={() => setIdx(i)} onClick={() => choose(r)} className={cn("relative flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left", active ? "text-strong" : "text-body")}>
                      {active && <motion.span layoutId="cmd-active" className="absolute inset-0 rounded-md bg-brand-soft" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
                      {r.kind === "file" ? (
                        <>
                          <FileIcon ext={r.file.ext} className="relative size-9" />
                          <span className="relative min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">{prettyName(r.file.name)}</span>
                            <span className="block truncate text-[11px] text-subtle">{SUBJECTS[r.file.subject].name}</span>
                          </span>
                          <TypeBadge type={r.file.type} className="relative" />
                        </>
                      ) : (
                        <>
                          <span className="relative grid size-9 place-items-center rounded-md" style={{ background: `color-mix(in oklab, ${SUBJECTS[r.key].color} 14%, transparent)` }}>
                            <FolderOpen className="size-4" style={{ color: SUBJECTS[r.key].color }} />
                          </span>
                          <span className="relative flex-1 text-sm font-semibold">{SUBJECTS[r.key].name}</span>
                          <span className="num relative text-[11px] text-subtle">{r.count} file</span>
                        </>
                      )}
                      {active && <CornerDownLeft className="relative size-4 text-subtle" />}
                    </button>
                  </li>
                )
              })}
            </ul>
            <div className="flex items-center gap-4 border-t border-line px-4 py-2.5 text-[11px] text-subtle">
              <span>
                <kbd className="num">↑↓</kbd> navigasi
              </span>
              <span>
                <kbd className="num">↵</kbd> buka
              </span>
              <span className="ml-auto">Pratinjau tanpa reload halaman</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
