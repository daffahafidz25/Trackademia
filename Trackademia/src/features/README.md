# Struktur fitur Trackademia

Setiap fitur (epic di WBS) punya folder sendiri di `src/features/`. Route di `src/app/` cukup tipis —
hanya memanggil komponen halaman dari folder fitur.

| Folder | Isi | PIC (WBS) |
|---|---|---|
| `landing/` | Landing page: hero, demo fitur, bento, cara kerja, Wrapped, FAQ, footer | Fada |
| `my-file/` | My File: Drive & auto-folder, upload + tagging, sinkron lampiran, filter & preview | Fada |
| `task-tracker/` | Kartu Task Tracker (tambah tugas, subtugas, simpan progress) | Radit |
| `focus-timer/` | Mini-player Focus Timer | Radit |

Fitur berikutnya dibuat dengan pola yang sama, misalnya `auth/` (SSO UI, profil — Dewa),
`schedule/` (jadwal kuliah), `dashboard/`, `reminder/`, `calendar-sync/` (Dewa), `wrapped/` (Dewa).

## Kode bersama (bukan milik satu fitur)
- `src/components/shared/` — logo, tombol, chip matkul, animasi reveal, tema, toast
- `src/components/layout/` — app shell setelah login (sidebar, topbar, bottom nav)
- `src/components/ui/` — komponen dasar (shadcn, shader background)
- `src/hooks/` — hook umum (mis. `use-focus-trap`)
- `src/lib/` — utilitas

## Aturan singkat
- Import antar-fitur lewat alias `@/features/<fitur>/…`; di dalam satu fitur boleh relatif (`./…`).
- Kalau sebuah komponen mulai dipakai ≥ 2 fitur, pindahkan ke `components/shared/`.
- Kerjakan tiap fitur di branch sendiri (`feature/<nama-fitur>`) lalu buka Pull Request ke `main`.
