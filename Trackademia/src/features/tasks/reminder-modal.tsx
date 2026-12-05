"use client"

import { useRef, useState } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, motion } from "motion/react"
import { BellRing, Check, Plus, X } from "lucide-react"
import { EASE } from "@/components/shared/primitives"
import { useToast } from "@/components/shared/toast"
import { useFocusTrap } from "@/hooks/use-focus-trap"
import { cn } from "@/lib/utils"
import { offsetLabel, type ReminderCfg } from "./data"
import { Switch } from "./task-drawer"

const AUTO: [number, string, string][] = [
  [72, "H-3", "3 hari sebelum deadline"],
  [24, "H-1", "1 hari sebelum deadline"],
  [6, "6 jam", "6 jam sebelum deadline"],
]

/** WBS: Pengaturan Waktu Pengingat Kustom — default untuk semua tugas yang pengingatnya aktif. */
export function ReminderModal({ open, cfg, onClose, onSave }: { open: boolean; cfg: ReminderCfg; onClose: () => void; onSave: (c: ReminderCfg) => Promise<void> }) {
  const ref = useRef<HTMLDivElement>(null)
  useFocusTrap(open, ref, onClose)
  if (typeof document === "undefined") return null
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[75] grid place-items-center px-4" role="dialog" aria-modal="true" aria-labelledby="rem-title">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="absolute inset-0 bg-[#040711]/60 backdrop-blur-sm" />
          <motion.div
            ref={ref}
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.3, ease: EASE }}
            className="surface relative flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-xl shadow-[var(--shadow-pop)]"
          >
            <ReminderForm cfg={cfg} onClose={onClose} onSave={onSave} />
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  )
}

/** The reminder settings form. `inline` = embedded in the Pengaturan page (no title bar, no Batal, stays open). */
export function ReminderForm({ cfg, onClose, onSave, inline }: { cfg: ReminderCfg; onClose?: () => void; onSave: (c: ReminderCfg) => Promise<void>; inline?: boolean }) {
  const toast = useToast()
  const [d, setD] = useState<ReminderCfg>(cfg)
  const [n, setN] = useState(2)
  const [unit, setUnit] = useState<1 | 24>(1)
  const [busy, setBusy] = useState(false)
  const custom = d.offsets.filter((h) => !AUTO.some(([a]) => a === h))
  const toggle = (h: number) =>
    setD((x) => ({
      ...x,
      offsets: x.offsets.includes(h) ? x.offsets.filter((o) => o !== h) : [...x.offsets, h].sort((a, b) => b - a),
    }))
  const addCustom = () => {
    const h = Math.max(1, Math.min(99, n || 1)) * unit
    if (!d.offsets.includes(h)) setD((x) => ({ ...x, offsets: [...x.offsets, h].sort((a, b) => b - a) }))
  }
  const browser = async (v: boolean) => {
    if (v) {
      try {
        if ((await Notification.requestPermission()) !== "granted") {
          toast({
            tone: "info",
            title: "Izin notifikasi browser ditolak",
            desc: "Aktifkan izin notifikasi untuk situs ini di pengaturan browser.",
          })
          return
        }
      } catch {
        toast({
          tone: "info",
          title: "Browser ini tidak mendukung notifikasi",
        })
        return
      }
    }
    setD((x) => ({ ...x, browser: v }))
  }
  const save = async () => {
    setBusy(true)
    try {
      await onSave(d)
      toast({
        tone: "success",
        title: "Pengingat disimpan",
        desc: d.offsets.length ? `${d.offsets.map(offsetLabel).join(", ")} sebelum deadline.` : "Tidak ada pengingat sebelum deadline.",
      })
      onClose?.()
    } catch {
      toast({ tone: "info", title: "Gagal menyimpan pengingat" })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {!inline && (
        <div className="flex items-center gap-3 border-b border-line p-5">
          <span className="grid size-10 place-items-center rounded-lg bg-brand-soft text-brand dark:text-glow">
            <BellRing className="size-5" />
          </span>
          <div className="flex-1">
            <h2 id="rem-title" className="text-lg font-bold tracking-tight text-strong">
              Atur pengingat
            </h2>
            <p className="text-xs text-subtle">Berlaku untuk semua tugas yang pengingatnya aktif.</p>
          </div>
          <motion.button whileTap={{ scale: 0.88 }} onClick={onClose} aria-label="Tutup" className="grid size-9 place-items-center rounded-pill border border-line text-strong hover:bg-muted">
            <X className="size-4" />
          </motion.button>
        </div>
      )}
      <div className={inline ? "space-y-5" : "flex-1 space-y-5 overflow-y-auto p-5"}>
        <section>
          <h3 className="mb-2 text-xs font-bold tracking-wide text-subtle uppercase">Otomatis sebelum deadline</h3>
          <div className="space-y-1.5">
            {AUTO.map(([h, a, b]) => (
              <div key={h} className="flex items-center gap-3 rounded-lg border border-line px-3.5 py-2.5">
                <div className="flex-1">
                  <p className="text-sm font-semibold text-strong">{a}</p>
                  <p className="text-[11px] text-subtle">{b}</p>
                </div>
                <Switch on={d.offsets.includes(h)} onChange={() => toggle(h)} label={`Pengingat ${a}`} />
              </div>
            ))}
          </div>
        </section>
        <section>
          <h3 className="mb-2 text-xs font-bold tracking-wide text-subtle uppercase">Kustom</h3>
          <div className="flex flex-wrap gap-1.5">
            <AnimatePresence initial={false}>
              {custom.map((h) => (
                <motion.span
                  key={h}
                  layout
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.8, opacity: 0 }}
                  className="flex items-center gap-1 rounded-pill bg-brand-soft py-1 pr-1 pl-2.5 text-xs font-semibold text-brand dark:text-glow"
                >
                  {offsetLabel(h)} sebelum
                  <button type="button" onClick={() => toggle(h)} aria-label={`Hapus pengingat ${offsetLabel(h)}`} className="grid size-5 place-items-center rounded-pill hover:bg-brand/15">
                    <X className="size-3" />
                  </button>
                </motion.span>
              ))}
            </AnimatePresence>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-body">
            <input
              type="number"
              min={1}
              max={99}
              value={n}
              onChange={(e) => setN(+e.target.value)}
              aria-label="Jumlah"
              className="num h-9 w-16 rounded-md border border-line bg-[var(--bg-surface-solid)] px-2 text-sm text-strong outline-none focus:border-brand"
            />
            <select
              value={unit}
              onChange={(e) => setUnit(+e.target.value as 1 | 24)}
              aria-label="Satuan"
              className="h-9 rounded-md border border-line bg-[var(--bg-surface-solid)] px-2 text-sm text-strong outline-none focus:border-brand"
            >
              <option value={1}>jam</option>
              <option value={24}>hari</option>
            </select>
            <span>sebelum deadline</span>
            <button type="button" onClick={addCustom} className="flex h-9 items-center gap-1 rounded-pill border border-line px-3 font-semibold text-strong hover:bg-brand-soft">
              <Plus className="size-3.5" /> Tambah
            </button>
          </div>
        </section>
        <section className="space-y-1.5">
          <h3 className="mb-2 text-xs font-bold tracking-wide text-subtle uppercase">Ringkasan & saluran</h3>
          <div className="flex items-center gap-3 rounded-lg border border-line px-3.5 py-2.5">
            <div className="flex-1">
              <p className="text-sm font-semibold text-strong">Ringkasan harian</p>
              <p className="text-[11px] text-subtle">Daftar tugas hari ini dikirim pada jam ini</p>
            </div>
            <input
              type="time"
              value={d.dailyTime}
              onChange={(e) =>
                setD((x) => ({
                  ...x,
                  dailyTime: e.target.value || x.dailyTime,
                }))
              }
              className="num h-9 rounded-md border border-line bg-[var(--bg-surface-solid)] px-2 text-sm text-strong outline-none [color-scheme:light] focus:border-brand dark:[color-scheme:dark]"
            />
          </div>
          {(
            [
              ["inApp", "Di dalam aplikasi", "Muncul di panel notifikasi"],
              ["browser", "Notifikasi browser", "Tetap muncul walau tab tidak aktif"],
            ] as const
          ).map(([k, a, b]) => (
            <div key={k} className="flex items-center gap-3 rounded-lg border border-line px-3.5 py-2.5">
              <div className="flex-1">
                <p className="text-sm font-semibold text-strong">{a}</p>
                <p className="text-[11px] text-subtle">{b}</p>
              </div>
              <Switch on={d[k]} onChange={(v) => (k === "browser" ? void browser(v) : setD((x) => ({ ...x, inApp: v })))} label={a} />
            </div>
          ))}
        </section>
      </div>
      <div className={inline ? "mt-5 flex justify-end" : "flex gap-2 border-t border-line p-4"}>
        {!inline && (
          <button type="button" onClick={onClose} className="h-11 rounded-pill border border-line px-5 text-sm font-semibold text-strong hover:bg-muted">
            Batal
          </button>
        )}
        <motion.button
          whileTap={{ scale: 0.96 }}
          disabled={busy}
          onClick={() => void save()}
          className={cn(
            inline ? "px-6" : "flex-1",
            "flex h-11 items-center justify-center gap-2 rounded-pill bg-[linear-gradient(135deg,#1D4ED8,#3B82F6)] text-sm font-semibold text-white shadow-[0_12px_28px_-12px_rgba(37,99,235,0.9)] disabled:opacity-60"
          )}
        >
          <Check className="size-4" /> Simpan pengingat
        </motion.button>
      </div>
    </>
  )
}
