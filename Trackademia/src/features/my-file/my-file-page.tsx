"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { AnimatePresence, animate, motion, useInView, useMotionValue, useScroll, useTransform } from "motion/react"
import { Archive, CalendarClock, FolderOpen, HardDrive, Link2, Plus, Search, UploadCloud } from "lucide-react"
import { ShaderAnimation } from "@/components/ui/shader-animation"
import { useTheme } from "@/components/shared/theme-provider"
import { EASE, Reveal, SpotlightCard, SplitReveal, SUBJECTS, fadeUp, staggerParent, useIntro, type SubjectKey } from "@/components/shared/primitives"
import { AppShell, COMMAND_EVENT, Topbar, USER } from "@/components/layout/app-shell"
import { useToast } from "@/components/shared/toast"
import { CommandModal } from "./command-modal"
import { ConnectModal } from "./connect-modal"
import { INITIAL_FILES, SEMESTER, SEMESTER_LABEL, SYNCED_LATER, type DocType, type FileItem } from "./data"
import { DriveCard } from "./drive-card"
import { DEFAULT_FILTERS, FileResults, Toolbar, applyFilters, type Filters } from "./explorer"
import { PreviewDrawer, PreviewPanel } from "./preview"
import { UploadDrawer } from "./upload-drawer"
import { prettyName } from "./file-visuals"

export function MyFilePage() {
  return (
    <AppShell active="my-file">
      <MyFile />
    </AppShell>
  )
}

function CountUp({ to, suffix = "", decimals = 0 }: { to: number; suffix?: string; decimals?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true })
  const mv = useMotionValue(0)
  const text = useTransform(mv, (v) => v.toFixed(decimals) + suffix)
  useEffect(() => {
    if (!inView) return
    const c = animate(mv, to, { duration: 1.3, ease: EASE })
    return () => c.stop()
  }, [inView, mv, to])
  return (
    <motion.span ref={ref} className="num">
      {text}
    </motion.span>
  )
}

const isWide = () => typeof window !== "undefined" && window.matchMedia("(min-width: 1280px)").matches

function MyFile() {
  const { ready } = useIntro()
  const { theme } = useTheme()
  const toast = useToast()
  const [files, setFiles] = useState<FileItem[]>(INITIAL_FILES)
  const [connected, setConnected] = useState(true)
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS)
  const [selected, setSelected] = useState<string | null>("f1")
  const [drawer, setDrawer] = useState(false)
  const [upload, setUpload] = useState(false)
  const [cmd, setCmd] = useState(false)
  const [connect, setConnect] = useState(false)
  const explorerRef = useRef<HTMLDivElement>(null)

  const set = useCallback((p: Partial<Filters>) => setFilters((f) => ({ ...f, ...p })), [])
  const list = useMemo(() => applyFilters(files, filters), [files, filters])
  const current = files.find((f) => f.id === selected) ?? null

  /* hero parallax */
  const heroRef = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ["start start", "end start"] })
  const heroY = useTransform(scrollYProgress, [0, 1], [0, 60])
  const heroO = useTransform(scrollYProgress, [0, 1], [1, 0.4])

  /* Ctrl/⌘+K + topbar search */
  useEffect(() => {
    const open = () => setCmd(true)
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setCmd(true)
      }
    }
    window.addEventListener(COMMAND_EVENT, open)
    window.addEventListener("keydown", key)
    return () => {
      window.removeEventListener(COMMAND_EVENT, open)
      window.removeEventListener("keydown", key)
    }
  }, [])

  /* WBS: Sinkronisasi Otomatis Lampiran Tugas → My File (live demo) */
  useEffect(() => {
    if (!ready || !connected) return
    const t1 = setTimeout(() => {
      setFiles((fs) => (fs.some((f) => f.id === SYNCED_LATER.id) ? fs : [SYNCED_LATER, ...fs]))
      toast({ tone: "sync", title: "Lampiran tugas tersinkron", desc: `“${prettyName(SYNCED_LATER.name)}” dari Tugas 3 otomatis masuk ke folder Kalkulus.` })
    }, 5200)
    return () => clearTimeout(t1)
  }, [ready, connected, toast])

  /* fade "Baru" badges */
  useEffect(() => {
    if (!files.some((f) => f.fresh)) return
    const t = setTimeout(() => setFiles((fs) => fs.map((f) => (f.fresh ? { ...f, fresh: false } : f))), 9000)
    return () => clearTimeout(t)
  }, [files])

  const select = (f: FileItem) => {
    setSelected(f.id)
    if (!isWide()) setDrawer(true)
  }
  const focusSubject = (s: SubjectKey | "all") => {
    set({ subject: s })
    explorerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
  }
  const retag = (id: string, type: DocType) => {
    setFiles((fs) => fs.map((f) => (f.id === id ? { ...f, type } : f)))
    toast({ tone: "success", title: "Tipe dokumen diperbarui", desc: `File ditandai sebagai “${type}”.` })
  }

  const stats = {
    total: files.length,
    fromTask: files.filter((f) => f.source.kind === "tugas").length,
    sizeGb: files.reduce((a, f) => a + f.sizeKb, 0) / 1024 / 1024 + 1.71,
    week: files.filter((f) => f.ts >= 85).length,
  }
  const recentSync = files.filter((f) => f.source.kind === "tugas").sort((a, b) => b.ts - a.ts).slice(0, 2)

  const enter = (d: number) => ({
    initial: { opacity: 0, y: 24, filter: "blur(8px)" },
    animate: ready ? { opacity: 1, y: 0, filter: "blur(0px)" } : {},
    transition: { duration: 0.9, delay: d, ease: EASE },
  })

  return (
    <>
      <Topbar crumbs={["Academic Tracker", SEMESTER, "My File"]} />

      {/* ─────────── Hero banner ─────────── */}
      <motion.section ref={heroRef} {...enter(0.15)} className="relative isolate mb-6 overflow-hidden rounded-xl border border-line">
        <motion.div aria-hidden style={{ y: heroY, opacity: heroO }} className="absolute inset-0 -z-10 scale-110 [mask-image:linear-gradient(90deg,transparent_0%,#000_45%)]">
          <ShaderAnimation variant={theme} speed={0.4} />
        </motion.div>
        <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,var(--bg-canvas)_20%,color-mix(in_oklab,var(--bg-canvas)_55%,transparent)_60%,transparent)]" />
        <div className="flex flex-col gap-6 p-6 sm:p-8 lg:flex-row lg:items-end lg:justify-between lg:p-10">
          <div className="max-w-xl">
            <motion.p {...enter(0.3)} className="text-sm font-semibold text-brand dark:text-glow">
              {SEMESTER_LABEL}
            </motion.p>
            <h1 className="mt-2 text-[clamp(2.2rem,5vw,3.6rem)] leading-[1] font-extrabold tracking-[-0.04em] text-strong">
              <SplitReveal text="My File," animateNow={ready} delay={0.35} />
              <br />
              <SplitReveal text="rapi dengan" accent="sendirinya." animateNow={ready} delay={0.5} />
            </h1>
            <motion.p {...enter(0.7)} className="mt-4 text-sm leading-relaxed text-body sm:text-base">
              Hai {USER.name.split(" ")[0]} — semua materi, soal ujian, dan lampiran tugasmu tersimpan per matkul di Google Drive. Cari, filter, dan pratinjau tanpa pindah halaman.
            </motion.p>
          </div>
          <motion.div {...enter(0.85)} className="flex flex-wrap gap-2">
            <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.95 }} onClick={() => setCmd(true)} className="glass flex h-12 items-center gap-2 rounded-pill px-5 text-sm font-semibold text-strong">
              <Search className="size-4" /> Cari cepat
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.95 }}
              disabled={!connected}
              onClick={() => setUpload(true)}
              className="group relative flex h-12 items-center gap-2 overflow-hidden rounded-pill bg-[linear-gradient(135deg,#1D4ED8_0%,#2563EB_45%,#38BDF8_120%)] px-6 text-sm font-semibold text-white shadow-[0_1px_0_0_rgba(255,255,255,0.35)_inset,0_14px_32px_-10px_rgba(37,99,235,0.8)] disabled:opacity-50"
            >
              <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 animate-shine bg-gradient-to-r from-transparent via-white/40 to-transparent" />
              <UploadCloud className="size-[18px] transition-transform group-hover:-translate-y-0.5" /> Upload File
            </motion.button>
          </motion.div>
        </div>
      </motion.section>

      <AnimatePresence mode="wait">
        {!connected ? (
          <motion.section key="disconnected" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="glass grid place-items-center rounded-xl px-6 py-20 text-center">
            <motion.div animate={{ y: [0, -10, 0] }} transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }} className="grid size-20 place-items-center rounded-2xl bg-[linear-gradient(135deg,#1D4ED8,#38BDF8)] text-white shadow-[0_20px_40px_-14px_rgba(37,99,235,0.9)]">
              <HardDrive className="size-9" />
            </motion.div>
            <h2 className="mt-6 text-2xl font-bold tracking-tight text-strong">Google Drive belum terhubung</h2>
            <p className="mt-2 max-w-md text-sm text-body">Hubungkan Drive dan Trackademia akan membuat folder <b className="text-strong">Academic Tracker</b> lengkap dengan subfolder semester & mata kuliah.</p>
            <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }} onClick={() => setConnect(true)} className="mt-6 flex h-12 items-center gap-2 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] px-6 text-sm font-semibold text-white shadow-[0_14px_32px_-10px_rgba(37,99,235,0.8)]">
              <Link2 className="size-4" /> Hubungkan Google Drive
            </motion.button>
          </motion.section>
        ) : (
          <motion.div key="connected" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {/* ─────────── Drive + stats bento ─────────── */}
            <motion.section variants={staggerParent(0.08, ready ? 0.9 : 0)} initial="hidden" animate={ready ? "show" : "hidden"} className="mb-10 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <motion.div variants={fadeUp} className="md:row-span-2 xl:col-span-2">
                <DriveCard
                  files={files}
                  subject={filters.subject}
                  onSubject={focusSubject}
                  onSync={() => toast({ tone: "success", title: "Drive tersinkron", desc: "Tidak ada perubahan baru di folder Academic Tracker." })}
                  onDisconnect={() => {
                    setConnected(false)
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
                    {(Object.keys(SUBJECTS) as SubjectKey[]).map((k) => {
                      const n = files.filter((f) => f.subject === k).length
                      return n ? <motion.span key={k} layout title={`${SUBJECTS[k].name}: ${n}`} style={{ flex: n, background: SUBJECTS[k].color }} /> : null
                    })}
                  </div>
                  <p className="mt-2 text-[11px] text-subtle">Distribusi per mata kuliah</p>
                </SpotlightCard>
              </motion.div>

              <motion.div variants={fadeUp}>
                <SpotlightCard className="h-full p-5">
                  <Stat icon={HardDrive} label="Penyimpanan Drive" tone="sky">
                    <CountUp to={stats.sizeGb} decimals={2} suffix=" GB" />
                  </Stat>
                  <div className="mt-4 h-2 overflow-hidden rounded-full bg-line">
                    <motion.div className="h-full rounded-full bg-[linear-gradient(90deg,#2563EB,#38BDF8)]" initial={{ width: 0 }} whileInView={{ width: `${(stats.sizeGb / 15) * 100}%` }} viewport={{ once: true }} transition={{ duration: 1.2, ease: EASE, delay: 0.3 }} />
                  </div>
                  <p className="num mt-2 text-[11px] text-subtle">dari 15 GB kuota Google</p>
                </SpotlightCard>
              </motion.div>

              <motion.div variants={fadeUp}>
                <SpotlightCard className="h-full p-5">
                  <Stat icon={Link2} label="Dari lampiran tugas" tone="teal" live>
                    <CountUp to={stats.fromTask} />
                  </Stat>
                  <ul className="mt-3 space-y-1.5">
                    <AnimatePresence initial={false}>
                      {recentSync.map((f) => (
                        <motion.li key={f.id} layout initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-2 text-[11px] text-body">
                          <span className="size-1.5 shrink-0 rounded-full" style={{ background: SUBJECTS[f.subject].color }} />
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
                    {[3, 5, 2, 6, 4, 7, Math.max(2, stats.week - 4)].map((h, i) => (
                      <motion.span key={i} className="flex-1 rounded-t-[4px] bg-[linear-gradient(180deg,var(--mk-violet),color-mix(in_oklab,var(--mk-violet)_40%,transparent))]" initial={{ height: 0 }} whileInView={{ height: `${(h / 8) * 100}%` }} viewport={{ once: true }} transition={{ delay: 0.2 + i * 0.05, duration: 0.6, ease: EASE }} style={{ opacity: i === 6 ? 1 : 0.5 }} />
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
                        {filters.subject === "all" ? "semester ini" : SUBJECTS[filters.subject].name}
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
                  <FileResults list={list} view={filters.view} selected={selected} onSelect={select} onReset={() => setFilters({ ...DEFAULT_FILTERS, view: filters.view })} />
                  <p className="mt-4 flex items-center gap-2 text-xs text-subtle">
                    <Archive className="size-3.5" /> Semester sebelumnya diarsipkan otomatis di folder Drive yang sama.
                  </p>
                </Reveal>
                <div className="hidden xl:block">
                  <Reveal delay={0.25} y={36} className="h-full">
                    <PreviewPanel file={current} onRetag={retag} onAction={(a) => toast({ tone: "info", title: a, desc: "Aksi demo — tersambung ke Google Drive API di versi penuh." })} />
                  </Reveal>
                </div>
              </div>
            </section>
          </motion.div>
        )}
      </AnimatePresence>

      <PreviewDrawer open={drawer} onClose={() => setDrawer(false)} file={current} onRetag={retag} onAction={(a) => toast({ tone: "info", title: a, desc: "Aksi demo — tersambung ke Google Drive API di versi penuh." })} />
      <UploadDrawer
        open={upload}
        onClose={() => setUpload(false)}
        onUploaded={(nf) => {
          setFiles((fs) => [...nf, ...fs])
          setFilters((f) => ({ ...f, q: "", type: "Semua", subject: "all", onlyTask: false, sort: "baru" }))
          setSelected(nf[0].id)
          toast({ tone: "success", title: `${nf.length} file tersimpan`, desc: `Academic Tracker / ${SEMESTER} / ${SUBJECTS[nf[0].subject].name} · #${nf[0].type}` })
        }}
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
      <ConnectModal
        open={connect}
        onClose={() => setConnect(false)}
        onDone={() => {
          setConnect(false)
          setConnected(true)
          toast({ tone: "success", title: "Google Drive terhubung", desc: "Folder Academic Tracker siap dipakai." })
        }}
      />
    </>
  )
}

function Stat({ icon: Icon, label, tone, live, children }: { icon: typeof FolderOpen; label: string; tone: string; live?: boolean; children: React.ReactNode }) {
  return (
    <div className="relative z-10">
      <div className="flex items-center justify-between">
        <span className="grid size-9 place-items-center rounded-md" style={{ background: `color-mix(in oklab, var(--mk-${tone}) 14%, transparent)`, color: `var(--mk-${tone})` }}>
          <Icon className="size-[18px]" />
        </span>
        {live && (
          <span className="flex items-center gap-1.5 text-[10px] font-bold text-mk-teal uppercase">
            <span className="size-1.5 animate-pulse rounded-full bg-mk-teal" /> Auto-sync
          </span>
        )}
      </div>
      <p className="mt-4 text-3xl font-bold tracking-tight text-strong">{children}</p>
      <p className="mt-0.5 text-xs text-subtle">{label}</p>
    </div>
  )
}
