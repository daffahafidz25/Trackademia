"use client"

import Link from "next/link"

import { useEffect, useState, type ReactNode } from "react"
import { AnimatePresence, motion } from "motion/react"
import { AtSign, Check, GraduationCap, LoaderCircle, X } from "lucide-react"
import { useRouter } from "next/navigation"
import { Topbar } from "@/components/layout/app-shell"
import { EASE } from "@/components/shared/primitives"
import { useToast } from "@/components/shared/toast"
import { initialsOf, useUser, type ApiUser } from "@/components/shared/user"
import { ApiError, api, errorText } from "@/lib/api"
import { cn } from "@/lib/utils"

const BIO_MAX = 280
const HANDLE_RE = /^[a-z0-9][a-z0-9._]{1,18}[a-z0-9]$/
const field = "h-11 w-full min-w-0 rounded-md border border-line bg-[var(--bg-surface-solid)] px-3 text-sm text-strong outline-none placeholder:text-subtle focus:border-brand"

/** Saran username dari identitas SSO (mis. "budi.santoso" -> "budi.santoso"), dibersihkan agar lolos aturan format. */
const suggestHandle = (sso: string) => sso.toLowerCase().replace(/[^a-z0-9._]/g, "").replace(/[._]{2,}/g, ".").replace(/^[._]+|[._]+$/g, "").slice(0, 20)

type Check = { state: "idle" | "checking" | "ok" | "bad"; msg?: string }

function Label({ children, hint, htmlFor }: { children: ReactNode; hint?: ReactNode; htmlFor: string }) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-3">
      <label htmlFor={htmlFor} className="text-xs font-semibold text-strong">
        {children}
      </label>
      {hint && <span className="text-[11px] text-subtle">{hint}</span>}
    </div>
  )
}

export function ProfilePage() {
  const { user, loaded } = useUser()
  // key: form dibuat ulang saat data user sampai dari server, supaya terisi nilai asli (bukan akun demo sementara)
  return (
    <>
      <Topbar crumbs={["Akun", "Profil"]} search="Cari…" />
      {loaded ? <ProfileForm key={user.username} /> : <div className="mx-auto h-96 max-w-4xl animate-pulse rounded-xl bg-muted/50" aria-hidden />}
      {loaded && user.profileDone && (
        <p className="mx-auto mt-6 max-w-4xl text-center text-xs text-subtle">
          Koneksi Google Drive & Calendar sekarang ada di{" "}
          <Link href="/pengaturan#google" className="font-semibold text-brand hover:underline dark:text-glow">
            Pengaturan → Integrasi Google
          </Link>
          .
        </p>
      )}
    </>
  )
}

function ProfileForm() {
  const { user, setUser } = useUser()
  const toast = useToast()
  const router = useRouter()
  const setup = !user.profileDone

  const [name, setName] = useState(user.name)
  const [handle, setHandle] = useState(user.handle ?? suggestHandle(user.username))
  const [bio, setBio] = useState(user.bio)
  const [major, setMajor] = useState(user.major)
  const [angkatan, setAngkatan] = useState(user.angkatan ? String(user.angkatan) : "")
  const [touched, setTouched] = useState(false)
  const [saving, setSaving] = useState(false)
  const [serverErr, setServerErr] = useState<string | null>(null)
  const [check, setCheck] = useState<Check>({ state: "idle" })

  const h = handle.trim().replace(/^@/, "").toLowerCase()
  const nameErr = name.trim().length < 2 ? "Nama minimal 2 karakter." : null
  const handleErr = !HANDLE_RE.test(h) ? "3–20 karakter: huruf kecil, angka, titik, atau garis bawah." : null
  const yr = Number(angkatan)
  const angkatanErr = angkatan && (!/^\d{4}$/.test(angkatan) || yr < 2000 || yr > 2100) ? "Isi 4 digit, mis. 2025." : null

  // cek ketersediaan username (debounce) — format dicek lokal dulu agar tidak membanjiri server
  useEffect(() => {
    if (!h || h === user.handle) return
    if (handleErr) return
    let cancelled = false
    const t = setTimeout(() => {
      if (!cancelled) setCheck({ state: "checking" })
      api<{ available: boolean; reason: string | null }>(`/api/profile/handle-available?handle=${encodeURIComponent(h)}`)
        .then((r) => !cancelled && setCheck(r.available ? { state: "ok" } : { state: "bad", msg: r.reason ?? "Username tidak tersedia." }))
        .catch(() => !cancelled && setCheck({ state: "idle" })) // gagal cek -> biarkan server memutuskan saat simpan
    }, 450)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [h, handleErr, user.handle])

  const handleStatus: Check = !h ? { state: "idle" } : h === user.handle ? { state: "ok" } : handleErr ? { state: "bad", msg: handleErr } : check
  const blocked = !!nameErr || !!handleErr || !!angkatanErr || handleStatus.state === "bad" || handleStatus.state === "checking"

  const submit = async () => {
    setTouched(true)
    setServerErr(null)
    if (blocked) return
    setSaving(true)
    try {
      const saved = await api<ApiUser>("/api/profile", {
        method: "PUT",
        json: { name: name.trim(), handle: h, bio: bio.trim() || null, major: major.trim() || null, angkatan: angkatan ? yr : null },
      })
      setUser(saved)
      toast({ tone: "success", title: setup ? "Profil siap!" : "Profil disimpan", desc: setup ? `Selamat datang, @${saved.handle}.` : "Perubahanmu sudah tersimpan." })
      if (setup) router.replace("/jadwal")
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setCheck({ state: "bad", msg: e.message })
      else setServerErr(errorText(e))
    } finally {
      setSaving(false)
    }
  }

  const enter = (d: number) => ({ initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.6, ease: EASE, delay: d } })

  return (
    <div className="mx-auto max-w-4xl">
      <motion.header {...enter(0.05)} className="mb-8">
        <p className="text-sm font-semibold text-brand dark:text-glow">{setup ? "Langkah terakhir" : "Akun"}</p>
        <h1 className="mt-2 text-[clamp(2rem,4.5vw,3rem)] leading-[1.05] font-extrabold tracking-[-0.04em] text-strong">{setup ? "Lengkapi profilmu" : "Profil"}</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-body sm:text-base">
          {setup ? "Kamu masuk lewat SSO UI. Pilih username dan ceritakan sedikit tentangmu — bisa diubah kapan saja." : "Ubah username, bio, dan info kuliahmu. Akun SSO UI-mu tidak terpengaruh."}
        </p>
      </motion.header>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <motion.form
          {...enter(0.15)}
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
          className="surface space-y-5 rounded-xl p-5 sm:p-7"
        >
          <div>
            <Label htmlFor="p-name">Nama tampilan</Label>
            <input id="p-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoComplete="name" aria-invalid={touched && !!nameErr} className={cn(field, touched && nameErr && "border-mk-rose")} />
            {touched && nameErr && <p className="mt-1.5 text-xs text-mk-rose">{nameErr}</p>}
          </div>

          <div>
            <Label htmlFor="p-handle" hint="Username unik, dipakai di Trackademia">
              Username
            </Label>
            <div className="relative">
              <AtSign aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" />
              <input
                id="p-handle"
                value={handle}
                maxLength={21}
                onChange={(e) => setHandle(e.target.value)}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="off"
                aria-invalid={handleStatus.state === "bad"}
                aria-describedby="p-handle-status"
                className={cn(field, "pr-10 pl-9", handleStatus.state === "bad" && "border-mk-rose", handleStatus.state === "ok" && "border-mk-emerald")}
              />
              <span aria-hidden className="absolute top-1/2 right-3 -translate-y-1/2">
                {handleStatus.state === "checking" && <LoaderCircle className="size-4 animate-spin text-subtle" />}
                {handleStatus.state === "ok" && <Check className="size-4 text-mk-emerald" />}
                {handleStatus.state === "bad" && <X className="size-4 text-mk-rose" />}
              </span>
            </div>
            <p id="p-handle-status" role="status" className={cn("mt-1.5 min-h-4 text-xs", handleStatus.state === "bad" ? "text-mk-rose" : handleStatus.state === "ok" ? "text-mk-emerald" : "text-subtle")}>
              {handleStatus.state === "bad" ? handleStatus.msg : handleStatus.state === "ok" ? `@${h} tersedia.` : handleStatus.state === "checking" ? "Mengecek…" : "Huruf kecil, angka, titik, atau garis bawah."}
            </p>
          </div>

          <div>
            <Label htmlFor="p-bio" hint={`${bio.length}/${BIO_MAX}`}>
              Bio <span className="font-normal text-subtle">(opsional)</span>
            </Label>
            <textarea id="p-bio" value={bio} maxLength={BIO_MAX} rows={4} onChange={(e) => setBio(e.target.value)} placeholder="Mis. Mahasiswa Ilmu Komputer, suka belajar sambil ngopi." className={cn(field, "h-auto resize-none py-2.5 leading-relaxed")} />
          </div>

          <div className="grid gap-5 sm:grid-cols-[1fr_140px]">
            <div>
              <Label htmlFor="p-major">
                Program studi <span className="font-normal text-subtle">(opsional)</span>
              </Label>
              <input id="p-major" value={major} maxLength={120} onChange={(e) => setMajor(e.target.value)} placeholder="Ilmu Komputer" className={field} />
            </div>
            <div>
              <Label htmlFor="p-angkatan">
                Angkatan <span className="font-normal text-subtle">(opsional)</span>
              </Label>
              <input id="p-angkatan" value={angkatan} inputMode="numeric" maxLength={4} onChange={(e) => setAngkatan(e.target.value.replace(/\D/g, ""))} placeholder="2025" aria-invalid={touched && !!angkatanErr} className={cn(field, "num", touched && angkatanErr && "border-mk-rose")} />
              {touched && angkatanErr && <p className="mt-1.5 text-xs text-mk-rose">{angkatanErr}</p>}
            </div>
          </div>

          <AnimatePresence>
            {serverErr && (
              <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} role="alert" className="rounded-md border border-mk-rose/30 bg-mk-rose/10 px-3 py-2 text-sm text-mk-rose">
                {serverErr}
              </motion.p>
            )}
          </AnimatePresence>

          <div className="flex items-center justify-end gap-3 pt-1">
            <motion.button
              type="submit"
              disabled={saving}
              whileHover={{ scale: saving ? 1 : 1.03 }}
              whileTap={{ scale: saving ? 1 : 0.96 }}
              className="relative flex h-12 items-center gap-2 overflow-hidden rounded-pill bg-[linear-gradient(135deg,#1D4ED8_0%,#2563EB_45%,#38BDF8_120%)] px-7 text-sm font-semibold text-white shadow-[0_1px_0_0_rgba(255,255,255,0.35)_inset,0_14px_32px_-10px_rgba(37,99,235,0.8)] disabled:opacity-60"
            >
              {saving && <LoaderCircle className="size-4 animate-spin" />}
              {saving ? "Menyimpan…" : setup ? "Simpan & mulai" : "Simpan perubahan"}
            </motion.button>
          </div>
        </motion.form>

        {/* pratinjau kartu profil */}
        <motion.aside {...enter(0.25)} aria-label="Pratinjau profil" className="lg:sticky lg:top-24 lg:self-start">
          <p className="mb-2 text-[10px] font-bold tracking-[0.12em] text-subtle uppercase">Pratinjau</p>
          <div className="surface rounded-xl p-5">
            <span className="grid size-16 place-items-center rounded-pill bg-[linear-gradient(135deg,#4F46E5,#38BDF8)] text-xl font-bold text-white">{initialsOf(name.trim() || user.name)}</span>
            <p className="mt-4 truncate text-lg font-bold tracking-tight text-strong">{name.trim() || "Nama kamu"}</p>
            <p className="truncate text-sm text-brand dark:text-glow">@{h || "username"}</p>
            <p className={cn("mt-3 text-sm leading-relaxed break-words", bio.trim() ? "text-body" : "text-subtle")}>{bio.trim() || "Bio-mu akan tampil di sini."}</p>
            {(major.trim() || angkatan) && (
              <p className="mt-4 flex items-center gap-2 border-t border-line pt-3 text-xs text-subtle">
                <GraduationCap className="size-4 shrink-0" />
                <span className="truncate">{[major.trim(), angkatan && `Angkatan ${angkatan}`].filter(Boolean).join(" · ")}</span>
              </p>
            )}
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-subtle">
            Masuk sebagai <span className="num font-semibold text-body">{user.username}</span> lewat SSO UI.
          </p>
        </motion.aside>
      </div>
    </div>
  )
}
