"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { Archive, CalendarClock, FolderOpen, HardDrive, Link2, Plus, UploadCloud } from "lucide-react"
import { HeaderPrimary, PageHeader } from "@/components/shared/page-header"
import { EASE, Reveal, SpotlightCard, fadeUp, staggerParent, useIntro } from "@/components/shared/primitives"
import { CatalogProvider, useCatalog } from "./catalog"
import { COMMAND_EVENT, Topbar } from "@/components/layout/app-shell"
import { firstName, useSemester, useUser } from "@/components/shared/user"
import { useGoogle } from "@/components/shared/google"
import { useToast } from "@/components/shared/toast"
import { useRemoteList } from "@/components/shared/backend"
import { API_URL, api, uploadForm } from "@/lib/api"
import { CountUp, Stat } from "@/components/shared/stat"
import { CommandModal } from "./command-modal"
import { ConnectModal } from "./connect-modal"
import { INITIAL_FILES, SYNCED_LATER, type DocType, type Ext, type FileItem } from "./data"
import { DriveCard } from "./drive-card"
import { DeleteDialog, shouldSkipDeleteConfirm } from "./delete-dialog"
import { DEFAULT_FILTERS, FileResults, Toolbar, applyFilters, type Filters } from "./explorer"
import { PreviewDrawer, PreviewPanel } from "./preview"
import { UploadDrawer, type UploadFn } from "./upload-drawer"
import { prettyName } from "./file-visuals"
import { useFileStats } from "./use-stats"

const isWide = () => typeof window !== "undefined" && window.matchMedia("(min-width: 1280px)").matches

type ApiFile = { id: string; name: string; ext: Ext; subject: string; type: string; sizeKb: number; pages: number; source: { kind: "upload" | "tugas"; task: string | null }; createdAt: string; semester: string; hasContent: boolean; driveLink: string | null; driveStatus: "synced" | "error" | null }

function relTime(iso: string) {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (min < 2) return "Baru saja"
  if (min < 60) return `${min} mnt lalu`
  const h = Math.round(min / 60)
  if (h < 24) return `${h} jam lalu`
  if (h < 48) return "Kemarin"
  return new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short" })
}
/** API row → explorer item (only called from effects/handlers, so reading the clock here is fine). */
const fromApi = (r: ApiFile): FileItem => ({
  id: r.id,
  name: r.name,
  ext: r.ext,
  subject: r.subject,
  type: r.type,
  sizeKb: r.sizeKb,
  pages: r.pages,
  updated: relTime(r.createdAt),
  ts: new Date(r.createdAt).getTime(),
  source: r.source.kind === "tugas" ? { kind: "tugas", task: r.source.task ?? "Tugas" } : { kind: "upload" },
  hasContent: r.hasContent,
  semester: r.semester,
  driveLink: r.driveLink ?? undefined,
  driveStatus: r.driveStatus ?? undefined,
  recent: Date.now() - new Date(r.createdAt).getTime() < 7 * 864e5,
})

export function MyFilePage() {
  return (
    <CatalogProvider>
      <MyFile />
    </CatalogProvider>
  )
}

function MyFile() {
  const { user } = useUser()
  const sem = useSemester()
  const { ready } = useIntro()
  const toast = useToast()
  const { list: files, setList: setFiles, mutate, online, loaded, reload } = useRemoteList<ApiFile, FileItem>("/api/files", INITIAL_FILES, fromApi, { waitForServer: true })
  const google = useGoogle()
  // offline demo keeps the old local "connected" toggle; with a backend, Drive status comes from Google
  const [demoConnected, setDemoConnected] = useState(true)
  const driveConnected = online ? !!google.status?.drive.connected : demoConnected
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS)
  const [selected, setSelected] = useState<string | null>(null)
  const [drawer, setDrawer] = useState(false)
  const [upload, setUpload] = useState(false)
  const [cmd, setCmd] = useState(false)
  const [connect, setConnect] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<FileItem | null>(null)
  const explorerRef = useRef<HTMLDivElement>(null)

  const set = useCallback((p: Partial<Filters>) => setFilters((f) => ({ ...f, ...p })), [])
  const { subjectOf } = useCatalog()
  const list = useMemo(() => applyFilters(files, filters, subjectOf), [files, filters, subjectOf])
  const current = files.find((f) => f.id === selected) ?? files[0] ?? null


  // /my-file?file=<id> (from the global search) opens that file once the list is loaded
  useEffect(() => {
    if (!loaded) return
    const url = new URL(window.location.href)
    const id = url.searchParams.get("file")
    if (!id) return
    if (files.some((f) => f.id === id)) {
      setTimeout(() => setSelected(id), 0)
      if (!isWide()) setTimeout(() => setDrawer(true), 250)
    }
    url.searchParams.delete("file")
    window.history.replaceState(null, "", url.pathname + url.search)
  }, [loaded, files])

  /* Ctrl/⌘+K + topbar search */
  useEffect(() => {
    // preventDefault = "handled here", so the global search stays closed
    const open = (e: Event) => {
      e.preventDefault()
      setCmd(true)
    }
    window.addEventListener(COMMAND_EVENT, open)
    return () => {
      window.removeEventListener(COMMAND_EVENT, open)
    }
  }, [])

  /* WBS: Sinkronisasi Otomatis Lampiran Tugas → My File — offline demo only. With a real backend, attachments
     arrive from the Tugas feature via POST /api/files/attach, so nothing fake is ever stored in a user's account. */
  const alreadySynced = files.some((f) => f.name === SYNCED_LATER.name)
  useEffect(() => {
    if (online || !ready || !loaded || alreadySynced || !demoConnected) return
    const t1 = setTimeout(() => {
      setFiles((fs) => (fs.some((f) => f.id === SYNCED_LATER.id) ? fs : [SYNCED_LATER, ...fs]))
      toast({ tone: "sync", title: "Lampiran tugas tersinkron", desc: `“${prettyName(SYNCED_LATER.name)}” dari Tugas 3 otomatis masuk ke folder Kalkulus.` })
    }, 5200)
    return () => clearTimeout(t1)
  }, [ready, demoConnected, loaded, alreadySynced, online, setFiles, toast])

  /* fade "Baru" badges */
  useEffect(() => {
    if (!files.some((f) => f.fresh)) return
    const t = setTimeout(() => setFiles((fs) => fs.map((f) => (f.fresh ? { ...f, fresh: false } : f))), 9000)
    return () => clearTimeout(t)
  }, [files, setFiles])

  const select = (f: FileItem) => {
    setSelected(f.id)
    if (!isWide()) setDrawer(true)
  }
  const focusSubject = (s: string | "all") => {
    set({ subject: s })
    explorerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
  }
  const retag = (id: string, type: DocType) => {
    mutate((fs) => fs.map((f) => (f.id === id ? { ...f, type } : f)), () => api(`/api/files/${id}`, { method: "PATCH", json: { type } }))
    toast({ tone: "success", title: "Tipe dokumen diperbarui", desc: `File ditandai sebagai “${type}”.` })
  }

  const uploadFiles: UploadFn = async (blobs, subject, type, onProgress) => {
    let items: FileItem[]
    if (online) {
      const form = new FormData()
      blobs.forEach((b) => form.append("files", b))
      form.append("subject", subject)
      form.append("type", type)
      const rows = await uploadForm<ApiFile[]>("/api/files", form, onProgress)
      items = rows.map((r) => ({ ...fromApi(r), fresh: true }))
    } else {
      for (let p = 10; p <= 100; p += 10) {
        onProgress(p)
        await new Promise((r) => setTimeout(r, 130))
      }
      const stamp = Date.now()
      items = blobs.map((b, i) => ({
        id: `u${stamp}-${i}`,
        name: b.name.replace(/\.[^.]+$/, "").replace(/\s+/g, "-"),
        ext: (b.name.split(".").pop() ?? "pdf") as Ext,
        subject,
        type,
        sizeKb: Math.max(1, Math.round(b.size / 1024)),
        updated: "Baru saja",
        ts: stamp + i,
        pages: 1,
        source: { kind: "upload" as const },
        semester: sem.label,
        fresh: true,
        recent: true,
      }))
    }
    setFiles((fs) => [...items, ...fs])
    setFilters((f) => ({ ...f, q: "", type: "Semua", subject: "all", onlyTask: false, sort: "baru" }))
    setSelected(items[0].id)
    toast({ tone: "success", title: `${items.length} file tersimpan`, desc: `Academic Tracker / ${items[0]?.semester ?? sem.label} / ${subjectOf(subject).name} · #${type}` })
    return items
  }
  const removeFile = (f: FileItem) => {
    setPendingDelete(null)
    if (selected === f.id) setSelected(null)
    mutate((fs) => fs.filter((x) => x.id !== f.id), () => api(`/api/files/${f.id}`, { method: "DELETE" }))
    const inDrive = !!f.driveLink || (driveConnected && !!f.hasContent)
    toast({ tone: "info", title: "File dihapus", desc: `“${prettyName(f.name)}” dihapus${inDrive ? " — salinan di Google Drive dipindah ke Sampah Drive." : "."}` })
  }
  const askDelete = (f: FileItem) => (shouldSkipDeleteConfirm() ? removeFile(f) : setPendingDelete(f))
  const onAction = (label: string) => {
    if (label.startsWith("Mengunduh") && current) {
      if (online && current.hasContent) {
        const a = document.createElement("a")
        a.href = `${API_URL}/api/files/${current.id}/content`
        a.click()
        return
      }
      toast({ tone: "info", title: "Belum ada isi file", desc: "Ini file contoh (demo). Upload file asli untuk bisa diunduh." })
      return
    }
    if (label.startsWith("Membuka di Google Drive") && current) {
      if (current.driveLink) {
        window.open(current.driveLink, "_blank", "noopener,noreferrer")
        return
      }
      if (online && !driveConnected) {
        toast({ tone: "info", title: "Google Drive belum terhubung", desc: "Hubungkan Drive di kartu Google Drive supaya file tersalin otomatis." })
        return
      }
      if (online) {
        toast({ tone: "info", title: "Belum ada di Drive", desc: current.hasContent ? "Klik Sinkron ulang di kartu Google Drive untuk menyalin file ini." : "Ini file contoh (demo) tanpa isi, jadi tidak disalin ke Drive." })
        return
      }
    }
    toast({ tone: "info", title: label, desc: "Aksi demo — tersambung ke Google Drive API di versi penuh." })
  }

  // stat cards come from the backend (app/routers/files.py); filtering & sorting the list stays here
  const fileStats = useFileStats(files)
  const stats = {
    total: fileStats.total,
    fromTask: fileStats.fromTask,
    // files copied into the student's Drive (demo: all of them once "connected")
    inDrive: online ? files.filter((f) => f.driveStatus === "synced").length : demoConnected ? files.length : 0,
    week: fileStats.addedWeek,
  }
  const perWeekday = fileStats.addedPerDay
  const peakWeekday = Math.max(1, ...perWeekday)
  const recentSync = files.filter((f) => f.source.kind === "tugas").sort((a, b) => b.ts - a.ts).slice(0, 2)

  return (
    <>
      <Topbar crumbs={["Academic Tracker", sem.label, "My File"]} />

      {/* ─────────── Header (ringkas) ─────────── */}
      <PageHeader
        eyebrow={sem.eyebrow}
        title="My File"
        accent="rapi otomatis."
        subtitle={
          <>
            {firstName(user) ? `Hai ${firstName(user)} · ` : ""}
            <span className="num">{files.length} file</span> · {driveConnected ? "tersinkron dengan Google Drive" : "Google Drive belum terhubung"}
          </>
        }
        actions={
          <>
            <HeaderPrimary disabled={!online && !demoConnected} onClick={() => setUpload(true)}>
              <UploadCloud className="size-[18px] transition-transform group-hover:-translate-y-0.5" /> Upload File
            </HeaderPrimary>
          </>
        }
      />

      <AnimatePresence mode="wait">
        {!online && !demoConnected ? (
          <motion.section key="disconnected" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="glass grid place-items-center rounded-xl px-6 py-20 text-center">
            <motion.div animate={{ y: [0, -10, 0] }} transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }} className="grid size-20 place-items-center rounded-2xl bg-[linear-gradient(135deg,#1D4ED8,#38BDF8)] text-white shadow-[0_20px_40px_-14px_rgba(37,99,235,0.9)]">
              <HardDrive className="size-9" />
            </motion.div>
            <h2 className="mt-6 text-2xl font-bold tracking-tight text-strong">Google Drive belum terhubung</h2>
            <p className="mt-2 max-w-md text-sm text-body">Hubungkan Drive dan Trackademia akan membuat folder <b className="text-strong">Academic Tracker</b> lengkap dengan subfolder semester & mata kuliah.</p>
            <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }} onClick={() => (online ? google.connect("drive", "/my-file") : setConnect(true))} className="mt-6 flex h-12 items-center gap-2 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] px-6 text-sm font-semibold text-white shadow-[0_14px_32px_-10px_rgba(37,99,235,0.8)]">
              <Link2 className="size-4" /> Hubungkan Google Drive
            </motion.button>
          </motion.section>
        ) : (
          <motion.div key="connected" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {/* ─────────── Drive + stats bento ─────────── */}
            <motion.section variants={staggerParent(0.08, ready ? 0.4 : 0)} initial="hidden" animate={ready ? "show" : "hidden"} className="mb-10 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 xl:grid-cols-4">
              <motion.div variants={fadeUp} className="min-w-0 md:row-span-2 xl:col-span-2">
                <DriveCard
                  files={files}
                  subject={filters.subject}
                  onSubject={focusSubject}
                  drive={online ? { configured: google.status?.configured ?? false, connected: driveConnected, email: google.status?.email ?? null, url: google.status?.drive.url ?? null, lastSync: google.status?.drive.lastSync ?? null } : null}
                  onConnect={() => google.connect("drive", "/my-file")}
                  onSync={async () => {
                    if (!online) {
                      toast({ tone: "success", title: "Drive tersinkron", desc: "Tidak ada perubahan baru di folder Academic Tracker." })
                      return
                    }
                    try {
                      const r = await google.syncDrive()
                      await reload()
                      toast({ tone: "success", title: "Google Drive tersinkron", desc: r.uploaded ? `${r.uploaded} file disalin ke folder Academic Tracker.` : `Semua file sudah ada di Drive · ${r.folders} folder matkul siap.` })
                    } catch (e) {
                      toast({ tone: "info", title: "Sinkron Drive gagal", desc: e instanceof Error ? e.message : "Coba lagi." })
                    }
                  }}
                  onDisconnect={() => {
                    if (online) {
                      google.disconnect().then(() => reload().catch(() => {}))
                      return
                    }
                    setDemoConnected(false)
                    toast({ tone: "info", title: "Google Drive diputus", desc: "File di Drive kamu tetap aman. Hubungkan lagi kapan saja." })
                  }}
                />
              </motion.div>

              <motion.div variants={fadeUp}>
                <SpotlightCard className="h-full p-5">
                  <Stat icon={FolderOpen} label="Total file semester ini" tone="cobalt">
                    <CountUp to={stats.total} />
                  </Stat>
                  <div className="mt-4 flex h-2 gap-0.5 overflow-hidden rounded-full">
                    {fileStats.perCourse.map(({ key, count }) => {
                      const s = subjectOf(key)
                      return <motion.span key={key} layout title={`${s.name}: ${count}`} style={{ flex: count, background: s.color }} />
                    })}
                  </div>
                  <p className="mt-2 text-[11px] text-subtle">Distribusi per mata kuliah</p>
                </SpotlightCard>
              </motion.div>

              <motion.div variants={fadeUp}>
                <SpotlightCard className="h-full p-5">
                  <Stat icon={HardDrive} label="File di Google Drive" tone="sky">
                    <CountUp to={stats.inDrive} />
                  </Stat>
                  <div className="mt-4 h-2 overflow-hidden rounded-full bg-line">
                    <motion.div className="h-full rounded-full bg-[linear-gradient(90deg,#2563EB,#38BDF8)]" initial={{ width: 0 }} whileInView={{ width: `${files.length ? (stats.inDrive / files.length) * 100 : 0}%` }} viewport={{ once: true }} transition={{ duration: 1.2, ease: EASE, delay: 0.3 }} />
                  </div>
                  <p className="mt-2 text-[11px] text-subtle">
                    {driveConnected ? (
                      <>
                        dari <span className="num">{files.length}</span> file sudah tersalin ke Drive
                      </>
                    ) : (
                      "Hubungkan Google Drive untuk menyalin file"
                    )}
                  </p>
                </SpotlightCard>
              </motion.div>

              <motion.div variants={fadeUp}>
                <SpotlightCard className="h-full p-5">
                  <Stat icon={Link2} label="Dari lampiran tugas" tone="teal" live="Auto-sync">
                    <CountUp to={stats.fromTask} />
                  </Stat>
                  <ul className="mt-3 space-y-1.5">
                    <AnimatePresence initial={false}>
                      {recentSync.map((f) => (
                        <motion.li key={f.id} layout initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-2 text-[11px] text-body">
                          <span className="size-1.5 shrink-0 rounded-full" style={{ background: subjectOf(f.subject).color }} />
                          <span className="truncate">{f.source.kind === "tugas" ? f.source.task : ""}</span>
                        </motion.li>
                      ))}
                    </AnimatePresence>
                  </ul>
                </SpotlightCard>
              </motion.div>

              <motion.div variants={fadeUp}>
                <SpotlightCard className="h-full p-5">
                  <Stat icon={CalendarClock} label="Ditambahkan minggu ini" tone="violet">
                    <CountUp to={stats.week} />
                  </Stat>
                  <div className="mt-3 flex h-10 items-end gap-1">
                    {perWeekday.map((h, i) => (
                      <motion.span
                        key={i}
                        title={`${["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"][i]}: ${h} file`}
                        className="flex-1 rounded-t-[4px] bg-[linear-gradient(180deg,var(--mk-violet),color-mix(in_oklab,var(--mk-violet)_40%,transparent))]"
                        initial={{ height: 0 }}
                        whileInView={{ height: `${Math.max(6, (h / peakWeekday) * 100)}%` }}
                        viewport={{ once: true }}
                        transition={{ delay: 0.2 + i * 0.05, duration: 0.6, ease: EASE }}
                        style={{ opacity: h === peakWeekday && h > 0 ? 1 : 0.5 }}
                      />
                    ))}
                  </div>
                  <p className="mt-1.5 flex justify-between text-[10px] text-subtle">
                    <span>Sen</span>
                    <span>Min</span>
                  </p>
                </SpotlightCard>
              </motion.div>
            </motion.section>

            {/* ─────────── Explorer (split view) ─────────── */}
            <section ref={explorerRef} className="scroll-mt-24" aria-labelledby="explorer-title">
              <Reveal className="mb-5 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 id="explorer-title" className="text-2xl font-bold tracking-tight text-strong sm:text-[1.7rem]">
                    Semua dokumen{" "}
                    <AnimatePresence mode="wait">
                      <motion.span key={filters.subject} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="inline-block font-serif font-normal italic text-brand dark:text-glow">
                        {filters.subject === "all" ? "semester ini" : subjectOf(filters.subject).name}
                      </motion.span>
                    </AnimatePresence>
                  </h2>
                  <p className="num mt-1 text-sm text-subtle">
                    {list.length} dari {files.length} file
                  </p>
                </div>
                <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }} onClick={() => setUpload(true)} className="flex h-10 items-center gap-1.5 rounded-pill border border-line bg-[var(--bg-surface-solid)] px-4 text-sm font-semibold text-strong hover:border-brand/40 sm:hidden">
                  <Plus className="size-4" /> Upload
                </motion.button>
              </Reveal>

              <Reveal delay={0.1} className="mb-4">
                <Toolbar files={files} filters={filters} set={set} />
              </Reveal>

              <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
                <Reveal delay={0.15} y={36}>
                  <FileResults list={list} view={filters.view} selected={current?.id ?? null} onSelect={select} onReset={() => setFilters({ ...DEFAULT_FILTERS, view: filters.view })} onDelete={askDelete} />
                  <p className="mt-4 flex items-center gap-2 text-xs text-subtle">
                    <Archive className="size-3.5" /> Semester sebelumnya diarsipkan otomatis di folder Drive yang sama.
                  </p>
                </Reveal>
                <div className="hidden xl:block">
                  <Reveal delay={0.25} y={36} className="h-full">
                    <PreviewPanel file={current} onRetag={retag} onAction={onAction} />
                  </Reveal>
                </div>
              </div>
            </section>
          </motion.div>
        )}
      </AnimatePresence>

      <PreviewDrawer open={drawer} onClose={() => setDrawer(false)} file={current} onRetag={retag} onAction={onAction} />
      <UploadDrawer
        open={upload}
        onClose={() => setUpload(false)}
        inUse={(k) => files.some((f) => f.subject === k)}
        onUpload={uploadFiles}
      />
      <CommandModal
        open={cmd}
        onClose={() => setCmd(false)}
        files={files}
        onPickFile={(f) => {
          setSelected(f.id)
          if (isWide()) explorerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
          else setTimeout(() => setDrawer(true), 250)
        }}
        onPickSubject={focusSubject}
      />
      <DeleteDialog file={pendingDelete} driveConnected={driveConnected} onCancel={() => setPendingDelete(null)} onConfirm={removeFile} />
      <ConnectModal
        open={connect}
        onClose={() => setConnect(false)}
        onDone={() => {
          setConnect(false)
          setDemoConnected(true)
          toast({ tone: "success", title: "Google Drive terhubung", desc: "Folder Academic Tracker siap dipakai." })
        }}
      />
    </>
  )
}
