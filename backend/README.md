# Trackademia API (Python)

Backend untuk fitur **Mata Kuliah**, **My File**, dan **Jadwal Kuliah**. Dibuat dengan **FastAPI + SQLAlchemy**,
database **SQLite** untuk lokal (bisa diganti PostgreSQL lewat `DATABASE_URL`).

## Menjalankan (Windows / PowerShell)

```powershell
cd "D:\Project DDP\backend"
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```

- Dokumentasi interaktif (Swagger): http://localhost:8000/docs
- Front-end (`Trackademia/`) otomatis memakai `http://localhost:8000`. Untuk alamat lain, isi
  `NEXT_PUBLIC_API_URL` di `Trackademia/.env.local`.
- Kalau backend tidak jalan, front-end tetap bisa dibuka dengan data contoh (muncul notifikasi "Mode demo").
- Pengaturan opsional: salin `.env.example` → `.env`.

## Tes

```powershell
.venv\Scripts\python -m pytest -q
```

Setiap tes memakai database & folder upload sementara sendiri.

## Struktur

```
app/
  main.py           FastAPI app, CORS, /api/health, /api/me
  config.py         pengaturan dari env / .env
  db.py             engine + session SQLAlchemy
  models.py         tabel: users, courses, doc_types, class_types, files, class_sessions
  schemas.py        body request/response (JSON camelCase, sama dengan front-end)
  deps.py           get_current_user (akun demo), helper lookup
  seed.py           katalog default + data contoh (Nadia Rahma)
  google/           OAuth Google (client.py), Drive (drive.py), Calendar (calendar.py)
  routers/
    catalog.py      /api/courses, /api/doc-types, /api/class-types
    files.py        /api/files (upload, attach dari Tugas, retag, unduh, hapus)
    schedule.py     /api/sessions (CRUD, /conflicts, /export.ics)
tests/              pytest (Google di-mock lewat httpx.MockTransport)
uploads/            file hasil upload (Academic Tracker/<semester>/<matkul>), tidak di-commit
```

## Endpoint

| Method | Path | Keterangan |
|---|---|---|
| GET | `/api/me` | user aktif (sementara akun demo) |
| GET/POST | `/api/courses` | daftar / tambah mata kuliah (nama + warna dari 8 palet, detail opsional) |
| PATCH/DELETE | `/api/courses/{key}` | ubah / hapus (hanya buatan user & belum dipakai) |
| GET/POST/DELETE | `/api/doc-types[/{name}]` | tipe dokumen My File |
| GET/POST/DELETE | `/api/class-types[/{name}]` | jenis pertemuan Jadwal |
| GET | `/api/files?subject=&type=&q=&source=` | daftar file (terbaru dulu) |
| POST | `/api/files` | upload multipart: `files` (maks 6), `subject`, `type` |
| POST | `/api/files/attach` | lampiran dari fitur Tugas → otomatis masuk My File |
| PATCH/DELETE | `/api/files/{id}` | ubah tipe/matkul/nama, hapus (file fisik ikut terhapus) |
| GET | `/api/files/{id}/content` | unduh isi file (`?inline=true` untuk pratinjau) |
| GET/POST | `/api/sessions` | daftar / tambah jadwal mingguan |
| PUT/PATCH/DELETE | `/api/sessions/{id}` | ubah penuh / sebagian, hapus |
| GET | `/api/sessions/conflicts` | pasangan jadwal yang bentrok |
| GET | `/api/sessions/export.ics` | ekspor ke Google/Apple Calendar/Outlook |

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

## Catatan untuk tim

- **Auth (Dewa):** belum ada SSO UI — semua request dianggap akun demo. Ganti `get_current_user` di `app/deps.py`
  untuk membaca sesi SSO; user baru otomatis dapat katalog default lewat `seed_user` (set `SEED_DEMO=0` agar
  tanpa data contoh).
- **Tugas (Radit):** saat lampiran tugas ditambahkan, panggil `POST /api/files/attach` supaya file masuk My File.
- **Google Drive/Calendar:** lihat bagian "Hubungkan Google Drive & Calendar". File tetap disimpan di `uploads/`;
  Drive adalah salinan. Sinkron Calendar ada di `app/google/calendar.py` (bagian Dewa di WBS — silakan dikembangkan).
- **Deploy:** front-end tetap di Vercel (Root Directory `Trackademia`). Backend perlu host Python terpisah
  (mis. Railway/Render/Fly) + PostgreSQL dan penyimpanan file persisten; set `CORS_ORIGINS` ke domain Vercel dan
  `NEXT_PUBLIC_API_URL` di Vercel ke URL backend.

## Tambahan fitur produktivitas

- `GET /api/focus/sessions` dan `POST /api/focus/sessions`: riwayat fokus dan pencatatan sesi selesai (UUID idempotent, task opsional).
- `GET /api/wrapped/availability` mengembalikan semester aktif atau berikutnya, waktu buka dan tutup, serta waktu perubahan status berikutnya (WIB). Di luar masa tayang, `GET /api/wrapped` hanya mengembalikan status tersebut.
- Wrapped Ganjil menghitung aktivitas 1 Agustus–31 Desember dan tayang 1 Desember–31 Januari tahun berikutnya. Wrapped Genap menghitung aktivitas 1 Februari–30 Juni dan tayang 1 Juni–31 Juli. Batas akhir `end` dan `closesAt` di API bersifat eksklusif. Laporan final dimulai pada 1 Januari atau 1 Juli.
  Peringkat mata kuliah mengikuti deadline seluruh tugas berlabel matkul. Ketepatan waktu, rata-rata selisih terhadap deadline, hari, dan jam produktif mengikuti waktu tugas ditandai selesai. File mengikuti tanggal masuk My File dan sesi fokus mengikuti waktu sesi selesai.
- `POST /api/google/calendar/pull`: tarik perubahan jadwal/deadline dan ulangi push yang tertunda; dipanggil tiap 60 detik ketika web aktif.
- Pengaturan Google Calendar tersedia di Profil. Deadline memakai akhir event 15 menit di kalender Trackademia.
- `create_all` dan `ensure_columns` akan menambah tabel `focus_sessions` serta kolom sinkronisasi nullable saat startup. Backup database sebelum mencoba.
