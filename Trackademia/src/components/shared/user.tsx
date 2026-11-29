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
}
export type User = ApiUser & { initials: string }

export const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?"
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
})

type Ctx = { user: User; loaded: boolean; setUser: (u: ApiUser) => void; logout: () => Promise<void> }
const UserCtx = createContext<Ctx>({ user: DEMO, loaded: true, setUser: () => {}, logout: async () => {} })
export const useUser = () => useContext(UserCtx)

/**
 * Memuat user yang login dari /api/auth/me.
 * - 401 -> kirim ke login SSO UI
 * - profil belum di-setup (username kosong) -> paksa ke halaman Profil dulu
 * - backend mati -> tetap pakai akun demo (mode offline)
 */
export function UserProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User>(DEMO)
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
        else setLoaded(true) // offline -> akun demo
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
