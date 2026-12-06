/** Thin client for the Python backend (folder `backend/`, Django + Django Ninja). */

/** Backend base URL. "/" or "" = same origin (production behind the Vercel /api proxy, see next.config.ts) —
 *  Vercel does not accept an empty env value, so set NEXT_PUBLIC_API_URL=/ there. */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "")

/** Halaman login SSO UI (backend mengarahkan ke sso.ui.ac.id, lalu kembali ke `next`). */
export const ssoLoginUrl = (next = "/dashboard") => `${API_URL}/api/auth/login?next=${encodeURIComponent(next)}`

/** Layar izin Google (dibuka sebagai navigasi, bukan fetch). service: drive | calendar | all */
export const googleConnectUrl = (service: "drive" | "calendar" | "all", next: string) => `${API_URL}/api/google/connect?service=${service}&next=${encodeURIComponent(next)}`

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
  }
}

type Detail = string | { msg?: string }[] | undefined
function messageOf(detail: Detail, status: number) {
  if (typeof detail === "string") return detail
  if (Array.isArray(detail) && detail[0]?.msg) return detail[0].msg.replace(/^Value error, /, "")
  return status >= 500 ? "Server sedang bermasalah. Coba lagi sebentar." : `Permintaan gagal (${status}).`
}

/** JSON request; throws ApiError with the backend's (Indonesian) message. */
export async function api<T>(path: string, init: Omit<RequestInit, "body"> & { json?: unknown; body?: BodyInit } = {}): Promise<T> {
  const { json, headers, ...rest } = init
  let res: Response
  try {
    res = await fetch(API_URL + path, {
      ...rest,
      credentials: "include", // cookie sesi SSO
      headers: json !== undefined ? { "Content-Type": "application/json", ...headers } : headers,
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    })
  } catch {
    throw new ApiError("Tidak bisa terhubung ke server Trackademia.", 0)
  }
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { detail?: Detail }
    throw new ApiError(messageOf(data.detail, res.status), res.status)
  }
  return (res.status === 204 ? undefined : await res.json()) as T
}

/** Per-file upload limit announced by the backend (GET /api/health → maxUploadMb; 4 MB on Vercel). */
let uploadLimitMb: number | null = null
export const setUploadLimitMb = (mb: number) => {
  uploadLimitMb = mb
}
const tooLarge = (name: string) => new ApiError(`“${name}” terlalu besar — maksimal ${uploadLimitMb ?? 4} MB per file.`, 413)

/** Multipart upload with progress (fetch has no upload progress, so XHR). */
export function uploadForm<T>(path: string, form: FormData, onProgress?: (pct: number) => void): Promise<T> {
  // refuse oversized files right away instead of sending megabytes the server will reject
  if (uploadLimitMb) {
    for (const v of form.values()) if (v instanceof File && v.size > uploadLimitMb * 1024 * 1024) return Promise.reject(tooLarge(v.name))
  }
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("POST", API_URL + path)
    xhr.withCredentials = true
    xhr.responseType = "json"
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100))
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.response as T)
      else {
        const detail = (xhr.response as { detail?: Detail } | null)?.detail
        // the host itself (e.g. Vercel, ~4.5 MB) may refuse the body before the API sees it — no JSON detail then
        reject(xhr.status === 413 && !detail ? new ApiError(`File terlalu besar untuk server — maksimal ${uploadLimitMb ?? 4} MB per file.`, 413) : new ApiError(messageOf(detail, xhr.status), xhr.status))
      }
    }
    xhr.onerror = () => reject(new ApiError("Upload gagal — koneksi ke server terputus.", 0))
    xhr.send(form)
  })
}

/** Download a file the backend generates (e.g. jadwal .ics, tugas .csv) and save it under the server-given name. */
export async function downloadFile(path: string, fallbackName: string): Promise<string> {
  let res: Response
  try {
    res = await fetch(API_URL + path, { credentials: "include" })
  } catch {
    throw new ApiError("Tidak bisa terhubung ke server Trackademia.", 0)
  }
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { detail?: Detail }
    throw new ApiError(messageOf(data.detail, res.status), res.status)
  }
  const name = /filename="?([^";]+)"?/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? fallbackName
  const url = URL.createObjectURL(await res.blob())
  const a = document.createElement("a")
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return name
}

export const errorText = (e: unknown) => (e instanceof Error ? e.message : "Terjadi kesalahan.")
