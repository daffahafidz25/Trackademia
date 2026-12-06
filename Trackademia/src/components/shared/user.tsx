"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { usePathname, useRouter } from "next/navigation"
import { ApiError, api, ssoLoginUrl } from "@/lib/api"

export const PROFILE_PATH = "/profil"

export type ApiUser = {
  username: string
  name: string
  major: string
  handle: string | null
  bio: string
  angkatan: number | null
  profileDone: boolean
  /** semester berjalan dari angkatan (backend: app/academic.py) */
  semester: number | null
  semesterLabel: string
  periodLabel: string
}
export type User = ApiUser & { initials: string }

export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?"
export const toUser = (u: ApiUser): User => ({ ...u, initials: initialsOf(u.name) })

/** Akun contoh: dipakai saat backend offline, supaya front-end tetap bisa dibuka (mode demo). */
const DEMO: User = toUser({
  username: "nadia.rahma",
  name: "Nadia Rahma",
  major: "Ilmu Komputer · 2025",
  handle: "nadia",
  bio: "",
  angkatan: 2025,
  profileDone: true,
  semester: 3,
  semesterLabel: "Semester 3",
  periodLabel: "Gasal 2026/2027",
})

/** Sementara /api/auth/me belum menjawab: kosong (jangan pernah menampilkan nama akun demo ke user asli). */
const PENDING: User = { ...toUser({ ...DEMO, name: "", handle: null, major: "", bio: "", angkatan: null, semesterLabel: "", periodLabel: "" }), initials: "" }

/** Nama depan untuk sapaan ("Halo, Fada"); kosong selama akun masih dimuat. */
export const firstName = (u: Pick<User, "name">) => u.name.split(" ")[0] ?? ""

type Ctx = { user: User; loaded: boolean; setUser: (u: ApiUser) => void; logout: () => Promise<void> }
const UserCtx = createContext<Ctx>({ user: DEMO, loaded: true, setUser: () => {}, logout: async () => {} })
export const useUser = () => useContext(UserCtx)

/** Semester berjalan user — dihitung dari angkatan di profil (mulai Juli tahun angkatan, 6 bulan per semester). */
export function useSemester() {
  const { user, loaded } = useUser()
  const label = user.semesterLabel || (loaded ? "Semester 1" : "")
  return { label, period: user.periodLabel, eyebrow: user.periodLabel ? `${label} · ${user.periodLabel}` : label }
}

/**
 * Memuat user yang login dari /api/auth/me.
 * - 401 -> kirim ke login SSO UI
 * - profil belum di-setup (username kosong) -> paksa ke halaman Profil dulu
 * - backend mati -> tetap pakai akun demo (mode offline)
 */
export function UserProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User>(PENDING)
  const [loaded, setLoaded] = useState(false)
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    let cancelled = false
    api<ApiUser>("/api/auth/me")
      .then((u) => {
        if (cancelled) return
        setUserState(toUser(u))
        setLoaded(true)
      })
      .catch((e) => {
        if (cancelled) return
        if (e instanceof ApiError && e.status === 401) window.location.assign(ssoLoginUrl(window.location.pathname))
        else {
          setUserState(DEMO) // offline -> akun demo
          setLoaded(true)
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (loaded && !user.profileDone && pathname !== PROFILE_PATH) router.replace(PROFILE_PATH)
  }, [loaded, user.profileDone, pathname, router])

  const setUser = useCallback((u: ApiUser) => setUserState(toUser(u)), [])
  const logout = useCallback(async () => {
    try {
      await api("/api/auth/logout", { method: "POST" })
    } finally {
      router.replace("/")
    }
  }, [router])

  const value = useMemo(() => ({ user, loaded, setUser, logout }), [user, loaded, setUser, logout])
  return <UserCtx.Provider value={value}>{children}</UserCtx.Provider>
}
