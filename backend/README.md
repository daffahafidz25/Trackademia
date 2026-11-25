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
  routers/
    catalog.py      /api/courses, /api/doc-types, /api/class-types
    files.py        /api/files (upload, attach dari Tugas, retag, unduh, hapus)
    schedule.py     /api/sessions (CRUD, /conflicts, /export.ics)
tests/              pytest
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

## Catatan untuk tim

- **Auth (Dewa):** belum ada SSO UI — semua request dianggap akun demo. Ganti `get_current_user` di `app/deps.py`
  untuk membaca sesi SSO; user baru otomatis dapat katalog default lewat `seed_user` (set `SEED_DEMO=0` agar
  tanpa data contoh).
- **Tugas (Radit):** saat lampiran tugas ditambahkan, panggil `POST /api/files/attach` supaya file masuk My File.
- **Google Drive/Calendar:** belum tersambung; file disimpan di folder `uploads/` dengan struktur yang sama
  seperti folder Academic Tracker di Drive.
- **Deploy:** front-end tetap di Vercel (Root Directory `Trackademia`). Backend perlu host Python terpisah
  (mis. Railway/Render/Fly) + PostgreSQL dan penyimpanan file persisten; set `CORS_ORIGINS` ke domain Vercel dan
  `NEXT_PUBLIC_API_URL` di Vercel ke URL backend.
