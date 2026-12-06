# Trackademia API (Python · Django)

Backend semua fitur Trackademia — Mata Kuliah, My File, Jadwal Kuliah, Tugas & pengingat, Dashboard, Focus Timer,
Semester Wrapped, login SSO UI, Google Drive & Calendar. Dibuat dengan **Django 6 + Django Ninja** (API JSON dengan
schema Pydantic), **Django Admin** untuk mengelola data, dan **migrasi Django** untuk skema database.
Database **SQLite** untuk lokal, **PostgreSQL (Neon)** di production lewat `DATABASE_URL`.

Front-end (`Trackademia/`, Next.js) tidak berubah: alamat `/api/...`, JSON camelCase, dan format error
`{"detail": ...}` sama persis dengan backend FastAPI sebelumnya.

## Menjalankan (Windows / PowerShell)

```powershell
cd "D:\Project DDP\backend"
python -m venv .venv
.venv\Scripts\python -m pip install -r ..\requirements.txt
.venv\Scripts\python manage.py migrate --fake-initial
.venv\Scripts\python manage.py runserver 8000
```

- Swagger (dokumentasi interaktif API): http://localhost:8000/api/docs
- Django Admin: http://localhost:8000/admin (lihat "Django Admin" di bawah)
- Front-end otomatis memakai `http://localhost:8000`. Alamat lain → `NEXT_PUBLIC_API_URL` di `Trackademia/.env.local`.
- Kalau backend mati, front-end tetap terbuka dengan data contoh ("Mode demo").
- Pengaturan: salin `.env.example` → `.env`. `--fake-initial` hanya perlu untuk database lama dari backend FastAPI
  (tabelnya dipakai ulang); database baru cukup `migrate`.

## Tes

```powershell
.venv\Scripts\python -m pytest -q
```

pytest-django + `trackademia/settings_test.py`: selalu SQLite di memori (tidak pernah menyentuh Neon), folder upload
sementara per tes, Google & SSO UI dipalsukan. Termasuk tes Admin, management command, validasi upload, dan migrasi
dari skema database lama.

## Struktur

Satu **Django app per area fitur** — tiap app punya `models.py` (tabel), `schemas.py` (bentuk JSON), `services.py`
(logika), `api.py` (endpoint Ninja), `admin.py` (halaman Admin), dan `migrations/`.

```
manage.py
trackademia/          proyek Django
  settings.py         pengaturan dari env / .env (DATABASE_URL, cookie, CORS, Google, …)
  settings_test.py    pengaturan pytest (SQLite di memori)
  api.py              NinjaAPI: /api/health, /api/me, gabungan router semua app
  urls.py             /api/ + /admin/
  wsgi.py · asgi.py   entrypoint server (Vercel: wsgi.py → `app`)
  startup.py          migrate otomatis saat start (AUTO_MIGRATE, kunci Postgres agar tidak dobel)
core/                 schema dasar (camelCase), auth API (sesi Django / akun demo), waktu WIB, semester
accounts/             User (SSO UI), login CAS, profil, data awal akun (onboarding.py)
catalog/              mata kuliah, tipe dokumen, jenis pertemuan
myfile/               file My File: upload + validasi isi, penyimpanan disk/DB, thumbnail, statistik
schedule/             jadwal kuliah: bentrok, statistik, ekspor .ics
tasks/                tugas + sub-tugas, pengingat & notifikasi, dashboard, ekspor CSV
focus/                riwayat Focus Timer, Semester Wrapped
integrations/         Google OAuth, Drive (salinan file), Calendar (jadwal & deadline)
templates/admin/      halaman login Admin + tombol "Masuk dengan SSO UI"
tests/                pytest
uploads/              file upload lokal (tidak di-commit)
```

## Django Admin (`/admin`)

Panel untuk melihat & merapikan data semua pengguna: pengguna (jumlah tugas/file, semester), mata kuliah (chip warna),
file (unduh isi, filter "ada isi / contoh"), jadwal, tugas (sub-tugas inline, progres, status berjalan/terlambat/
selesai, aksi "Tandai selesai"), pengingat, notifikasi, sesi fokus, koneksi Google (token **tidak** pernah ditampilkan).
Menghapus file dari Admin ikut menghapus isinya; menghapus pengguna ikut menghapus semua datanya.

Siapa yang bisa masuk:
- **Mahasiswa/dosen UI** → login SSO UI biasa (tombol di halaman login Admin), lalu dijadikan staf:
  `python manage.py make_admin budi.santoso` (`--superuser` untuk semua izin, `--revoke` untuk mencabut).
  Di production butuh proxy Vercel (`API_PROXY_TARGET`) supaya `/admin` satu domain dengan cookie login.
- **Akun lokal ber-password** (mis. untuk development): `python manage.py createsuperuser`.

## Management command

| Perintah | Fungsi |
|---|---|
| `python manage.py make_admin <username> [--superuser] [--revoke]` | beri/cabut akses Admin untuk akun SSO UI |
| `python manage.py seed_demo [--reset]` | buat (ulang) akun demo Nadia Rahma beserta data contoh |
| `python manage.py send_reminders [--user <username>]` | buat notifikasi H-x & terlambat untuk semua pengguna (untuk cron) |
| `python manage.py storage_report [--cleanup]` | laporan penyimpanan My File; `--cleanup` hapus file yatim di disk |
| `python manage.py migrate --fake-initial` | terapkan migrasi; tabel lama dari backend FastAPI dipakai ulang |

## Validasi

- Body JSON divalidasi schema Pydantic (Ninja) → 422 `{"detail": [{"msg": …}]}`; aturan bisnis → 4xx `{"detail": "…"}`.
- Upload: maks 6 file per kiriman, batas `MAX_UPLOAD_MB`, format yang didukung saja, dan **isi file dicek** (magic
  bytes): `virus.exe` yang di-rename jadi `tugas.pdf`, atau file kosong/rusak, ditolak 415 sebelum disimpan.
  Satu file buruk dalam satu kiriman = tidak ada yang disimpan.
- Database: nama matkul/tipe unik per pengguna, username profil unik, matkul yang masih dipakai tidak bisa dihapus.

## Endpoint

Daftar lengkap + coba langsung: `/api/docs`. Ringkasan:

| Method | Path | Keterangan |
|---|---|---|
| GET | `/api/health` | status + `maxUploadMb` (publik) |
| GET | `/api/me`, `/api/auth/me` | user aktif (+ semester dari angkatan) |
| GET | `/api/auth/login?next=` → `/api/auth/callback` | login SSO UI (CAS), membuat sesi Django |
| POST | `/api/auth/logout` | keluar (+ alamat logout SSO UI) |
| GET/PUT | `/api/profile`, `/api/profile/handle-available` | profil (username unik, bio, angkatan) |
| GET/POST, PATCH/DELETE | `/api/courses[/{key}]` | mata kuliah (8 palet warna, detail opsional) |
| GET/POST/DELETE | `/api/doc-types[/{name}]`, `/api/class-types[/{name}]` | tipe dokumen & jenis pertemuan |
| GET/POST | `/api/files` | daftar (`subject`, `type`, `q`, `source`) / upload multipart |
| GET | `/api/files/stats` | statistik My File |
| POST | `/api/files/attach` | lampiran dari Tugas tanpa isi |
| PATCH/DELETE | `/api/files/{id}` | ubah / hapus (isi + salinan Drive ikut) |
| GET | `/api/files/{id}/content[?inline=true]`, `/api/files/{id}/thumbnail` | unduh / pratinjau / thumbnail WebP |
| GET/POST, PUT/PATCH/DELETE | `/api/sessions[/{id}]` | jadwal mingguan |
| GET | `/api/sessions/stats`, `/conflicts`, `/export.ics` | statistik, bentrok, ekspor kalender |
| GET/POST, PUT/DELETE | `/api/tasks[/{id}]` | tugas + sub-tugas |
| POST/DELETE | `/api/tasks/{id}/files[/{fileId}]` | lampiran tugas (masuk My File bertipe "Tugas") |
| GET | `/api/tasks/export.csv`, `/api/dashboard` | ekspor CSV, ringkasan dashboard |
| GET/PUT | `/api/settings/reminders` | pengaturan pengingat |
| GET/POST, DELETE | `/api/notifications[...]` | notifikasi (+ `/{id}/read`, `/read-all`) |
| GET/POST/DELETE | `/api/focus/sessions` | riwayat Focus Timer |
| GET | `/api/wrapped`, `/api/wrapped/availability` | Semester Wrapped |

## Hubungkan Google Drive & Calendar

Trackademia memakai OAuth 2.0 Google dengan izin seminimal mungkin:

| Layanan | Scope | Artinya |
|---|---|---|
| Drive | `drive.file` | Hanya file/folder yang dibuat Trackademia — isi Drive lain **tidak** bisa dibaca |
| Calendar | `calendar.app.created` | Hanya kalender "Trackademia — Jadwal Kuliah" — kalender pribadi **tidak** disentuh |

Token disimpan **terenkripsi** (kunci diturunkan dari `SECRET_KEY`; ganti `SECRET_KEY` = semua user perlu hubungkan ulang).

### Sekali saja: buat OAuth Client di Google Cloud (gratis)

1. Buka https://console.cloud.google.com → buat project baru, mis. **Trackademia**.
2. **APIs & Services → Library**: aktifkan **Google Drive API** dan **Google Calendar API**.
3. **APIs & Services → OAuth consent screen** (Google Auth Platform):
   - User type **External**, isi nama aplikasi "Trackademia" + email.
   - **Data access / Scopes**: tambahkan `.../auth/drive.file` dan `.../auth/calendar.app.created`.
   - **Audience → Test users**: tambahkan email Google kamu & anggota tim (selama status *Testing*, hanya
     test users yang bisa menghubungkan).
4. **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Application type **Web application**.
   - **Authorized redirect URIs**: `http://localhost:8000/api/google/callback`
     (production: `https://<domain-backend>/api/google/callback`).
5. Salin **Client ID** & **Client secret** ke `backend/.env`:

   ```
   GOOGLE_CLIENT_ID=xxxxxxxx.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=GOCSPX-xxxxxxxx
   ```

6. Restart backend. Di My File klik **Hubungkan** di kartu Google Drive; di Jadwal klik **Hubungkan Google Calendar**.

> Saat status *Testing*, Google menampilkan peringatan "Google hasn't verified this app" — klik **Continue**.
> Refresh token aplikasi berstatus Testing kedaluwarsa setelah 7 hari (cukup hubungkan ulang). Untuk dipakai umum,
> ajukan verifikasi aplikasi di OAuth consent screen.

### Cara kerjanya

- **Drive** — saat terhubung, dibuat folder `Academic Tracker / <SEMESTER> / <matkul>`. Setiap upload di My File ikut
  disalin ke folder matkulnya (tombol "Buka di Drive"); ganti matkul = file dipindah; hapus = file masuk Sampah Drive.
  Tombol **Sinkron ulang** menyalin file lama yang belum ada di Drive dan membuat ulang folder yang terhapus.
- **Calendar** — setiap jadwal dengan toggle "Sinkron ke Google Calendar" menjadi acara berulang mingguan sampai akhir
  semester (`SEMESTER_START` + `SEMESTER_WEEKS`) dengan pengingat sesuai jadwal. Menambah/mengubah/menghapus jadwal
  langsung mengubah acaranya. **Dua arah:** kalau jam/hari/ruang digeser di Google Calendar, tombol **Google Calendar**
  di halaman Jadwal menarik perubahan itu ke Trackademia; acara yang dihapus di Google membuat jadwalnya dilepas
  (toggle sinkron mati).
- **Putuskan** mencabut izin & menghapus token. File di Drive dan kalender di Google tetap ada (milik user).

| Method | Path | Keterangan |
|---|---|---|
| GET | `/api/google/status` | koneksi Drive/Calendar, email, tautan folder/kalender |
| GET | `/api/google/connect?service=drive\|calendar\|all&next=/my-file` | buka layar izin Google (navigasi) |
| GET | `/api/google/callback` | dipanggil Google setelah izin diberikan |
| POST | `/api/google/disconnect` | cabut izin |
| POST | `/api/google/drive/sync` | buat folder + salin file yang belum ada |
| POST | `/api/google/calendar/sync` | tarik perubahan dari Google lalu kirim semua jadwal |
| POST | `/api/google/calendar/pull` | tarik perubahan jadwal/deadline + ulangi push tertunda (tiap 60 dtk saat web aktif) |

## Deploy ke server

**Production saat ini: Vercel + Neon.** Backend = project Vercel kedua dari root repo (entrypoint
`backend.trackademia.wsgi:app` di `pyproject.toml` root — Vercel membaca dependency dari file itu, jadi
`requirements.txt` & `pyproject.toml` harus selalu sama). Isi file upload disimpan di database (`FILE_STORAGE=db`,
tabel `file_blobs`, otomatis bila `DATABASE_URL` bukan SQLite) dan `MAX_UPLOAD_MB=4` (batas kiriman Vercel ~4,5 MB).

**Pindah dari backend FastAPI ke Django — data tetap aman.** Model Django memakai nama tabel & kolom yang sama persis.
Saat cold start pertama, `AUTO_MIGRATE` (bawaan nyala untuk Postgres) menjalankan `migrate --fake-initial`:
tabel yang sudah ada **ditandai** terpasang (tidak dibuat ulang, tidak dikosongkan), lalu Django hanya menambah
kolom login Admin di `users` (`password`, `is_staff`, …) dan tabel bawaannya (`django_session`, `django_admin_log`, …).
Disarankan: buat branch/backup Neon dulu (Neon → Branches → Create branch) sebelum deploy pertama.

Env yang dipakai (lengkap: `.env.production.example`): `DATABASE_URL`, `SECRET_KEY` (**jangan diganti** — token
Google terenkripsi dengan kunci ini), `BACKEND_URL`, `FRONTEND_URL`, `CORS_ORIGINS`, `COOKIE_SECURE=1`,
`COOKIE_SAMESITE`, `ALLOW_DEMO_USER=0`, `GOOGLE_CLIENT_ID/SECRET`, `MAX_UPLOAD_MB`, `DEBUG=0`. Nilai lama dari backend
FastAPI tetap berlaku (termasuk `postgresql+psycopg://…`).

**Front-end (Vercel, Root Directory `Trackademia`)** — pilih salah satu:

| | Proxy lewat Vercel (disarankan tanpa domain sendiri) | Domain sendiri (`app.` + `api.`) |
|---|---|---|
| Env front-end | `NEXT_PUBLIC_API_URL=/`, `API_PROXY_TARGET=<alamat backend>` | `NEXT_PUBLIC_API_URL=https://api.domainmu` |
| `BACKEND_URL` (backend) | alamat situs front-end | `https://api.domainmu` |
| `FRONTEND_URL` / `CORS_ORIGINS` | alamat situs front-end | `https://app.domainmu` |
| `COOKIE_SAMESITE` | `lax` | `lax` |

Dengan proxy, `/api/*`, `/admin/*`, dan `/static/*` (CSS Admin) diteruskan ke backend (`Trackademia/next.config.ts`),
jadi cookie login adalah cookie pihak pertama dan Admin bisa dibuka dari domain front-end.

**Alternatif: Render** (`render.yaml` di root): Postgres + disk `/var/data` (upload di disk), gunicorn,
`migrate --fake-initial` sebagai pre-deploy.

**Layanan luar**
- **Google Cloud Console** → redirect URI `<BACKEND_URL>/api/google/callback`, origin `FRONTEND_URL`.
- **SSO UI** → login kembali ke `<BACKEND_URL>/api/auth/callback`.

**Cek setelah deploy** — `<BACKEND_URL>/api/health` → `{"status":"ok"}`, `/api/docs` terbuka, lalu dari situs:
login SSO, data lama masih ada, tambah jadwal & tugas, upload file (thumbnail muncul), hubungkan Google, ekspor
`.ics`/CSV, dan buka `/admin` dengan akun yang sudah `make_admin`.

## Semester Wrapped

- `GET /api/wrapped/availability` mengembalikan semester aktif atau berikutnya, waktu buka dan tutup, serta waktu perubahan status berikutnya (WIB). Di luar masa tayang, `GET /api/wrapped` hanya mengembalikan status tersebut.
- Wrapped Ganjil menghitung aktivitas 1 Agustus–31 Desember dan tayang 1 Desember–31 Januari tahun berikutnya. Wrapped Genap menghitung aktivitas 1 Februari–30 Juni dan tayang 1 Juni–31 Juli. Batas akhir `end` dan `closesAt` di API bersifat eksklusif. Laporan final dimulai pada 1 Januari atau 1 Juli.
  Peringkat mata kuliah mengikuti deadline seluruh tugas berlabel matkul. Ketepatan waktu, rata-rata selisih terhadap deadline, hari, dan jam produktif mengikuti waktu tugas ditandai selesai. File mengikuti tanggal masuk My File dan sesi fokus mengikuti waktu sesi selesai.
