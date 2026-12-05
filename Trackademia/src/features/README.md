# Struktur fitur Trackademia

Setiap fitur (epic di WBS) punya folder sendiri di `src/features/`. Route di `src/app/` cukup tipis —
hanya memanggil komponen halaman dari folder fitur.

| Folder | Isi | PIC (WBS) |
|---|---|---|
| `landing/` | Landing page: hero, demo fitur, bento, cara kerja, Wrapped, FAQ, footer | Fada |
| `my-file/` | My File: Drive & auto-folder, upload + tagging, sinkron lampiran, filter & preview | Fada |
| `schedule/` | Jadwal Kuliah: tampilan minggu/hari/matkul, tambah-ubah-hapus, deteksi bentrok, pengingat, ekspor .ics | Fada |
| `task-tracker/` | Kartu Task Tracker di bento landing (demo) | Radit |
| `tasks/` | Tugas `/tugas`: daftar + filter, drawer detail/tambah/ubah (sub-tugas = progres, lampiran → My File), pengaturan pengingat; `workspace.tsx` dipakai juga oleh Dashboard | Radit |
| `dashboard/` | Dashboard `/dashboard`: statistik, tugas mendesak + filter, donut progres, tugas per matkul, notifikasi | Radit |
| `focus-timer/` | `timer.tsx` (FocusTimerProvider di AppShell: Pomodoro/istirahat panjang/kustom, alarm, modal selesai, Picture-in-Picture), `mini-player.tsx` (mini + panel melayang), `pip.tsx`, halaman `/focus` | Radit |
| `settings/` | Halaman Pengaturan `/pengaturan` (tampilan, notifikasi, timer, akademik, Google, akun & data) | Fada |
| `notifications/` | NotificationsProvider (satu feed untuk lonceng & Dashboard, polling + suara) dan popup lonceng di topbar | Radit |

Fitur berikutnya dibuat dengan pola yang sama, misalnya `auth/` (SSO UI, profil — Dewa),
`calendar-sync/` (Dewa), `wrapped/` (Dewa).

## Kode bersama (bukan milik satu fitur)
- `src/components/shared/` — logo, tombol, chip matkul, animasi reveal, tema, toast, `stat` (CountUp + Stat),
  `courses` (katalog mata kuliah bersama My File & Jadwal), `add-label-panel` (form tambah label + warna)
- `src/components/layout/` — app shell setelah login (sidebar, topbar, bottom nav), dipasang sekali di `app/(app)/layout.tsx`
- `src/components/ui/` — komponen dasar (shadcn, shader background)
- `src/hooks/` — hook umum (`use-focus-trap`, `use-now` = jam klien tanpa membaca waktu saat render)
- `src/lib/` — utilitas

## Aturan singkat
- Import antar-fitur lewat alias `@/features/<fitur>/…`; di dalam satu fitur boleh relatif (`./…`).
- Kalau sebuah komponen mulai dipakai ≥ 2 fitur, pindahkan ke `components/shared/`.
- Kerjakan tiap fitur di branch sendiri (`feature/<nama-fitur>`) lalu buka Pull Request ke `main`.
