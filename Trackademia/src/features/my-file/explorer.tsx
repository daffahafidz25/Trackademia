"use client"

import { AnimatePresence, LayoutGroup, motion } from "motion/react"
import { ArrowDownWideNarrow, Eye, FilterX, LayoutGrid, Link2, List, Search, SearchX, Trash2 } from "lucide-react"
import { CourseChip, useCatalog, type Course } from "./catalog"
import { cn } from "@/lib/utils"
import { UNKNOWN_COURSE, UNKNOWN_KEY } from "@/components/shared/courses"
import { formatSize, type DocType, type FileItem } from "./data"
import { FileIcon, PaperThumb, TypeBadge, prettyName } from "./file-visuals"

export type Filters = {
  q: string
  type: DocType | "Semua"
  subject: string | "all"
  onlyTask: boolean
  sort: "baru" | "nama" | "ukuran"
  view: "list" | "grid"
}
export const DEFAULT_FILTERS: Filters = { q: "", type: "Semua", subject: "all", onlyTask: false, sort: "baru", view: "list" }

export function applyFilters(files: FileItem[], f: Filters, subjectOf: (k: string) => Course) {
  const q = f.q.trim().toLowerCase()
  const list = files.filter(
    (x) =>
      (f.type === "Semua" || x.type === f.type) &&
      (f.subject === "all" || (f.subject === UNKNOWN_KEY ? !!subjectOf(x.subject).unknown : x.subject === f.subject)) &&
      (!f.onlyTask || x.source.kind === "tugas") &&
      (!q || prettyName(x.name).toLowerCase().includes(q) || subjectOf(x.subject).name.toLowerCase().includes(q))
  )
  if (f.sort === "baru") list.sort((a, b) => b.ts - a.ts)
  if (f.sort === "nama") list.sort((a, b) => a.name.localeCompare(b.name))
  if (f.sort === "ukuran") list.sort((a, b) => b.sizeKb - a.sizeKb)
  return list
}

/* ───────────────────────────── Toolbar (WBS: Pencarian & Filter) ───────────────────────────── */
export function Toolbar({ files, filters, set }: { files: FileItem[]; filters: Filters; set: (p: Partial<Filters>) => void }) {
  const { subjects, types, subjectOf } = useCatalog()
  const inSubject = (x: FileItem) => filters.subject === "all" || (filters.subject === UNKNOWN_KEY ? !!subjectOf(x.subject).unknown : x.subject === filters.subject)
  const counts = (t: DocType | "Semua") => files.filter((x) => (t === "Semua" || x.type === t) && inSubject(x)).length
  const hasUnknown = files.some((x) => subjectOf(x.subject).unknown)
  const dirty = filters.q || filters.type !== "Semua" || filters.subject !== "all" || filters.onlyTask

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <label className="group relative flex h-13 min-w-0 flex-1 items-center rounded-pill border border-line bg-[var(--bg-surface-solid)] pr-4 pl-1.5 shadow-[0_10px_28px_-18px_rgba(37,99,235,0.55)] transition-[border-color,box-shadow] focus-within:border-brand/50 focus-within:shadow-[0_0_0_4px_color-mix(in_oklab,var(--brand-primary)_14%,transparent)] lg:h-11 lg:pl-1">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand transition-colors group-focus-within:bg-brand group-focus-within:text-white lg:size-9 dark:text-glow">
            <Search className="size-[18px] lg:size-4" />
          </span>
          <input
            value={filters.q}
            onChange={(e) => set({ q: e.target.value })}
            placeholder="Cari nama file atau matkul…"
            aria-label="Cari file"
            className="h-full min-w-0 flex-1 bg-transparent pl-3 text-base text-strong outline-none placeholder:text-subtle lg:text-sm"
          />
          <AnimatePresence>
            {filters.q && (
              <motion.button initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} onClick={() => set({ q: "" })} className="text-xs font-semibold text-subtle hover:text-strong">
                Hapus
              </motion.button>
            )}
          </AnimatePresence>
        </label>

        <div className="flex items-center gap-2">
          <div className="flex h-11 min-w-0 flex-1 items-center rounded-pill border border-line bg-[var(--bg-surface-solid)] p-1 lg:flex-none" role="radiogroup" aria-label="Urutkan">
            <ArrowDownWideNarrow className="mx-1.5 hidden size-4 shrink-0 self-center text-subtle sm:block" />
            {(["baru", "nama", "ukuran"] as const).map((s) => (
              <button
                key={s}
                role="radio"
                aria-checked={filters.sort === s}
                onClick={() => set({ sort: s })}
                className={cn(
                  "relative h-full flex-1 rounded-pill px-3 text-xs font-semibold capitalize transition-colors lg:flex-none",
                  filters.sort === s ? "text-strong" : "text-subtle hover:text-strong"
                )}
              >
                {filters.sort === s && <motion.span layoutId="sort-pill" className="absolute inset-0 rounded-pill bg-brand-soft" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
                <span className="relative">{s === "baru" ? "Terbaru" : s}</span>
              </button>
            ))}
          </div>
          <div className="flex h-11 shrink-0 items-center rounded-pill border border-line bg-[var(--bg-surface-solid)] p-1" role="radiogroup" aria-label="Tampilan">
            {(["list", "grid"] as const).map((v) => {
              const Icon = v === "list" ? List : LayoutGrid
              return (
                <button
                  key={v}
                  role="radio"
                  aria-checked={filters.view === v}
                  aria-label={v === "list" ? "Tampilan daftar" : "Tampilan grid"}
                  onClick={() => set({ view: v })}
                  className={cn("relative grid h-full w-10 place-items-center rounded-pill transition-colors lg:w-9", filters.view === v ? "text-white" : "text-subtle hover:text-strong")}
                >
                  {filters.view === v && <motion.span layoutId="view-pill" className="absolute inset-0 rounded-pill bg-brand" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
                  <Icon className="relative size-4" />
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* type tabs */}
      <div
        className="flex gap-1 overflow-x-auto rounded-pill border border-line bg-[var(--bg-surface-solid)] p-1 [scrollbar-width:none] max-lg:[mask-image:linear-gradient(to_right,black_calc(100%-28px),transparent)] max-lg:pr-7 lg:w-fit lg:max-w-full"
        role="tablist"
        aria-label="Tipe dokumen"
      >
        {["Semua", ...types.map((x) => x.name)].map((t) => {
          const on = filters.type === t
          return (
            <motion.button
              key={t}
              role="tab"
              aria-selected={on}
              whileTap={{ scale: 0.95 }}
              onClick={() => set({ type: t })}
              className={cn("relative flex h-9 shrink-0 items-center gap-2 rounded-pill px-4 text-[13px] font-semibold transition-colors", on ? "text-white" : "text-body hover:text-strong")}
            >
              {on && (
                <motion.span
                  layoutId="type-tab"
                  className="absolute inset-0 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] shadow-[0_8px_20px_-8px_rgba(37,99,235,0.9)]"
                  transition={{ type: "spring", stiffness: 400, damping: 32 }}
                />
              )}
              <span className="relative">{t}</span>
              <span className={cn("num relative rounded-pill px-1.5 text-[10px]", on ? "bg-white/25" : "bg-muted text-subtle")}>{counts(t)}</span>
            </motion.button>
          )
        })}
      </div>

      {/* subject chips + task toggle */}
      <div className="flex items-center gap-3">
        <div className="-mx-1 flex min-w-0 flex-1 gap-1.5 overflow-x-auto px-1 py-0.5 [scrollbar-width:none] max-lg:[mask-image:linear-gradient(to_right,black_calc(100%-24px),transparent)] max-lg:pr-6">
          <button
            onClick={() => set({ subject: "all" })}
            className={cn(
              "h-8 shrink-0 rounded-pill border px-3.5 text-xs font-semibold transition-colors",
              filters.subject === "all" ? "border-brand bg-brand-soft text-strong" : "border-line text-body hover:text-strong"
            )}
          >
            Semua matkul
          </button>
          {subjects.map((s) => {
            const k = s.key
            const on = filters.subject === k
            return (
              <motion.button
                key={k}
                whileTap={{ scale: 0.94 }}
                onClick={() => set({ subject: on ? "all" : k })}
                className={cn(
                  "flex h-8 shrink-0 items-center gap-1.5 rounded-pill border px-3.5 text-xs font-semibold transition-colors",
                  on ? "text-strong" : "border-line text-body hover:text-strong"
                )}
                style={on ? { borderColor: s.color, background: `color-mix(in oklab, ${s.color} 14%, transparent)` } : undefined}
              >
                <span className="size-1.5 rounded-full" style={{ background: s.color }} />
                {s.name}
              </motion.button>
            )
          })}
          {hasUnknown && (
            <motion.button
              whileTap={{ scale: 0.94 }}
              onClick={() => set({ subject: filters.subject === UNKNOWN_KEY ? "all" : UNKNOWN_KEY })}
              className={cn(
                "flex h-8 shrink-0 items-center gap-1.5 rounded-pill border px-3.5 text-xs font-semibold transition-colors",
                filters.subject === UNKNOWN_KEY ? "border-subtle bg-muted text-strong" : "border-dashed border-line text-subtle hover:text-strong"
              )}
            >
              <span className="size-1.5 rounded-full bg-[var(--text-subtle)]" />
              {UNKNOWN_COURSE}
            </motion.button>
          )}
        </div>
        <button
          role="switch"
          aria-checked={filters.onlyTask}
          onClick={() => set({ onlyTask: !filters.onlyTask })}
          className="hidden shrink-0 items-center gap-2 text-xs font-semibold text-body sm:flex"
        >
          <Link2 className="size-3.5 text-mk-sky" /> Dari tugas
          <span className={cn("relative h-5 w-9 rounded-pill transition-colors", filters.onlyTask ? "bg-brand" : "bg-line")}>
            <motion.span
              layout
              transition={{ type: "spring", stiffness: 600, damping: 32 }}
              className={cn("absolute top-0.5 size-4 rounded-full bg-white shadow", filters.onlyTask ? "right-0.5" : "left-0.5")}
            />
          </span>
        </button>
        <AnimatePresence>
          {dirty && (
            <motion.button
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              onClick={() => set({ ...DEFAULT_FILTERS, view: filters.view, sort: filters.sort })}
              className="flex shrink-0 items-center gap-1 text-xs font-semibold text-brand hover:underline dark:text-glow"
            >
              <FilterX className="size-3.5" /> Reset
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

/* ───────────────────────────── Results ───────────────────────────── */
export function FileResults({
  list,
  view,
  selected,
  onSelect,
  onReset,
  onDelete,
}: {
  list: FileItem[]
  view: Filters["view"]
  selected: string | null
  onSelect: (f: FileItem) => void
  onReset: () => void
  onDelete: (f: FileItem) => void
}) {
  if (!list.length) {
    return (
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="surface grid place-items-center rounded-xl px-6 py-16 text-center">
        <motion.div
          animate={{ rotate: [0, -8, 8, 0] }}
          transition={{ repeat: Infinity, duration: 3.2, ease: "easeInOut" }}
          className="grid size-16 place-items-center rounded-xl bg-brand-soft text-brand dark:text-glow"
        >
          <SearchX className="size-7" />
        </motion.div>
        <p className="mt-4 font-bold text-strong">Tidak ada file yang cocok</p>
        <p className="mt-1 max-w-sm text-sm text-subtle">Coba ubah kata kunci atau filter. Lampiran tugas baru akan otomatis muncul di sini.</p>
        <button onClick={onReset} className="mt-5 rounded-pill border border-line px-4 py-2 text-sm font-semibold text-strong hover:bg-brand-soft">
          Reset filter
        </button>
      </motion.div>
    )
  }

  return (
    <LayoutGroup>
      {view === "list" ? (
        <div className="surface overflow-hidden rounded-xl">
          <div className="hidden grid-cols-[minmax(0,1fr)_116px_92px_68px_84px] gap-4 border-b border-line py-3 pr-14 pl-5 text-[11px] font-bold tracking-wider text-subtle uppercase lg:grid">
            <span>Nama</span>
            <span>Mata kuliah</span>
            <span>Tipe</span>
            <span className="text-right">Ukuran</span>
            <span className="text-right">Diubah</span>
          </div>
          <motion.ul layout aria-label="Daftar file">
            <AnimatePresence mode="popLayout" initial={false}>
              {list.map((f, i) => (
                <motion.li
                  key={f.id}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.15 } }}
                  transition={{ type: "spring", stiffness: 380, damping: 34, delay: Math.min(i, 10) * 0.025 }}
                >
                  <Row file={f} selected={selected === f.id} onSelect={onSelect} onDelete={onDelete} />
                </motion.li>
              ))}
            </AnimatePresence>
          </motion.ul>
        </div>
      ) : (
        <motion.ul layout className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-4" aria-label="Daftar file">
          <AnimatePresence mode="popLayout" initial={false}>
            {list.map((f, i) => (
              <motion.li
                key={f.id}
                layout
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ type: "spring", stiffness: 380, damping: 32, delay: Math.min(i, 10) * 0.03 }}
              >
                <Card file={f} selected={selected === f.id} onSelect={onSelect} onDelete={onDelete} />
              </motion.li>
            ))}
          </AnimatePresence>
        </motion.ul>
      )}
    </LayoutGroup>
  )
}

function SourceTag({ file }: { file: FileItem }) {
  if (file.source.kind !== "tugas") return null
  return (
    <span className="inline-flex items-center gap-1 rounded-[6px] bg-mk-sky/12 px-1.5 py-0.5 text-[10px] font-semibold text-mk-sky" title={`Lampiran dari ${file.source.task}`}>
      <Link2 className="size-3" /> Lampiran tugas
    </span>
  )
}

function FreshBadge() {
  return (
    <motion.span
      initial={{ scale: 0 }}
      animate={{ scale: 1 }}
      exit={{ scale: 0 }}
      className="rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#38BDF8)] px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-white uppercase"
    >
      Baru
    </motion.span>
  )
}

function DeleteButton({ file, onDelete, className }: { file: FileItem; onDelete: (f: FileItem) => void; className?: string }) {
  return (
    <motion.button
      type="button"
      whileHover={{ scale: 1.08 }}
      whileTap={{ scale: 0.88 }}
      onClick={(e) => {
        e.stopPropagation()
        onDelete(file)
      }}
      aria-label={`Hapus ${prettyName(file.name)}`}
      title="Hapus file"
      className={cn("grid size-8 place-items-center rounded-pill text-subtle transition-colors hover:bg-mk-rose/12 hover:text-mk-rose focus-visible:text-mk-rose", className)}
    >
      <Trash2 className="size-4" />
    </motion.button>
  )
}

function Row({ file, selected, onSelect, onDelete }: { file: FileItem; selected: boolean; onSelect: (f: FileItem) => void; onDelete: (f: FileItem) => void }) {
  return (
    <div className="group/row relative border-b border-line last:border-b-0">
      <button
        onClick={() => onSelect(file)}
        aria-pressed={selected}
        className={cn(
          "group relative grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-3 pr-12 pl-4 text-left transition-colors hover:bg-muted/70 lg:grid-cols-[minmax(0,1fr)_116px_92px_68px_84px] md:pr-14 md:pl-5",
          selected && "bg-brand-soft/70 hover:bg-brand-soft/70"
        )}
      >
        {selected && (
          <motion.span layoutId="row-selected" className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-brand dark:bg-glow" transition={{ type: "spring", stiffness: 420, damping: 34 }} />
        )}
        {file.fresh && (
          <motion.span
            aria-hidden
            initial={{ opacity: 0.9 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 2.6, delay: 0.4 }}
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,color-mix(in_oklab,var(--brand-glow)_30%,transparent),transparent)]"
          />
        )}
        <span className="flex min-w-0 items-center gap-3">
          <FileIcon ext={file.ext} className="transition-transform duration-300 group-hover:scale-105 group-hover:-rotate-3" />
          <span className="min-w-0">
            <span className="flex items-center gap-2">
              <span className="truncate text-sm font-semibold text-strong">{prettyName(file.name)}</span>
              <AnimatePresence>{file.fresh && <FreshBadge />}</AnimatePresence>
            </span>
            <span className="mt-1 flex flex-wrap items-center gap-1.5">
              <CourseChip s={file.subject} className="lg:hidden" />
              <TypeBadge type={file.type} className="lg:hidden" />
              <SourceTag file={file} />
              {file.source.kind === "upload" && <span className="hidden text-[11px] text-subtle lg:inline">{file.pages} halaman</span>}
            </span>
          </span>
        </span>
        <span className="hidden lg:block">
          <CourseChip s={file.subject} />
        </span>
        <span className="hidden lg:block">
          <TypeBadge type={file.type} />
        </span>
        <span className="num hidden text-right text-xs text-body lg:block">{formatSize(file.sizeKb)}</span>
        <span className="flex items-center justify-end gap-2 text-xs text-subtle">
          <span className="hidden whitespace-nowrap sm:inline">{file.updated}</span>
          <Eye className="size-4 text-brand opacity-0 transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-100 sm:-translate-x-1 dark:text-glow" />
        </span>
      </button>
      <DeleteButton file={file} onDelete={onDelete} className="absolute top-1/2 right-2 -translate-y-1/2 md:right-3 lg:opacity-60 lg:group-hover/row:opacity-100 lg:focus-visible:opacity-100" />
    </div>
  )
}

function Card({ file, selected, onSelect, onDelete }: { file: FileItem; selected: boolean; onSelect: (f: FileItem) => void; onDelete: (f: FileItem) => void }) {
  return (
    <div className="group/card relative">
      <motion.button
        whileHover={{ y: -4 }}
        whileTap={{ scale: 0.97 }}
        onClick={() => onSelect(file)}
        aria-pressed={selected}
        className={cn("surface group relative block w-full overflow-hidden rounded-lg text-left transition-[border-color,box-shadow]", selected && "border-brand/60 shadow-[var(--shadow-pop)]")}
      >
        <div className="relative h-36 overflow-hidden bg-[radial-gradient(circle_at_50%_120%,color-mix(in_oklab,var(--brand-glow)_22%,transparent),transparent_70%)] px-2 pt-3">
          <div className="transition-transform duration-500 ease-out group-hover:-translate-y-2 group-hover:scale-[1.04]">
            <PaperThumb file={file} />
          </div>
          <span className="absolute top-2.5 left-2.5">
            <FileIcon ext={file.ext} className="size-8" />
          </span>
          <span className="absolute top-2.5 right-2.5">
            <AnimatePresence>{file.fresh && <FreshBadge />}</AnimatePresence>
          </span>
        </div>
        <div className="border-t border-line p-3">
          <p className="truncate text-[13px] font-semibold text-strong">{prettyName(file.name)}</p>
          <div className="mt-1.5 flex items-center gap-1.5">
            <TypeBadge type={file.type} />
            <span className="num ml-auto text-[10px] text-subtle">{formatSize(file.sizeKb)}</span>
          </div>
          <div className="mt-1.5 flex items-center gap-1.5">
            <CourseChip s={file.subject} />
            {file.source.kind === "tugas" && <Link2 className="size-3.5 text-mk-sky" aria-label="Lampiran tugas" />}
          </div>
        </div>
      </motion.button>
      <DeleteButton file={file} onDelete={onDelete} className="absolute right-2 bottom-2 bg-[var(--bg-surface-solid)] lg:opacity-0 lg:group-hover/card:opacity-100 lg:focus-visible:opacity-100" />
    </div>
  )
}
