"use client"

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { ApiError, api, ssoLoginUrl } from "@/lib/api"

export type User = { name: string; initials: string; major: string; username: string }

const DEMO: User = { name: "Nadia Rahma", initials: "NR", major: "Ilmu Komputer · 2025", username: "nadia.rahma" }
const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?"

type Ctx = { user: User; logout: () => Promise<void> }
const UserCtx = createContext<Ctx>({ user: DEMO, logout: async () => {} })
export const useUser = () => useContext(UserCtx)

/** Memuat user yang login. 401 -> kirim ke login SSO UI; backend mati -> tetap pakai data demo (mode offline). */
export function UserProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User>(DEMO)
  const router = useRouter()

  useEffect(() => {
    let cancelled = false
    api<{ username: string; name: string; major: string }>("/api/auth/me")
      .then((u) => !cancelled && setUser({ username: u.username, name: u.name, major: u.major, initials: initialsOf(u.name) }))
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401) window.location.assign(ssoLoginUrl(window.location.pathname))
      })
    return () => {
      cancelled = true
    }
  }, [])

  const logout = useCallback(async () => {
    try {
      await api("/api/auth/logout", { method: "POST" })
    } finally {
      router.replace("/")
    }
  }, [router])

  return <UserCtx.Provider value={{ user, logout }}>{children}</UserCtx.Provider>
}
