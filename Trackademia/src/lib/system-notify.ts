/**
 * OS-level notifications (Windows Action Center / macOS Notification Center) through the browser's Notification API.
 * They only appear when (1) the site is allowed in the browser and (2) the OS lets the browser show notifications.
 */
export type NotifyPermission = NotificationPermission | "unsupported"

export function notifyPermission(): NotifyPermission {
  return typeof window === "undefined" || typeof Notification === "undefined" ? "unsupported" : Notification.permission
}

/** Ask once (must run inside a click). Resolves to the resulting state. */
export async function ensureNotifyPermission(): Promise<NotifyPermission> {
  const p = notifyPermission()
  if (p !== "default") return p
  try {
    return await Notification.requestPermission()
  } catch {
    return "unsupported"
  }
}

/** Show an OS notification; clicking it brings Trackademia back. Returns false when not allowed. */
export function showSystemNotification(title: string, body: string, opts: { sticky?: boolean; tag?: string } = {}) {
  if (notifyPermission() !== "granted") return false
  try {
    const n = new Notification(title, { body, icon: "/icon.svg", badge: "/icon.svg", tag: opts.tag, requireInteraction: opts.sticky ?? false })
    n.onclick = () => {
      window.focus()
      n.close()
    }
    return true
  } catch {
    return false
  }
}

/** Plain-language help per state, for toasts / settings */
export const NOTIFY_HELP = {
  denied: "Notifikasi diblokir untuk situs ini. Klik ikon gembok/pengaturan di kiri alamat situs → Notifications → Allow, lalu muat ulang halaman.",
  unsupported: "Browser ini tidak mendukung notifikasi. Coba pakai Chrome atau Edge terbaru.",
  os: "Kalau tetap tidak muncul: buka Windows Settings → System → Notifications, pastikan Google Chrome (atau Edge) ON dan Do not disturb mati.",
} as const
