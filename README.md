<p align="center">
  <img src="Trackademia/public/brand/trackademia-horizontal-color.svg" alt="Trackademia" width="360">
</p>

<p align="center">
  <b>Academic tracker untuk mahasiswa UI: jadwal kuliah, tugas, file, dan fokus belajar dalam satu tempat.</b>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs" alt="Next.js 16">
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=000" alt="React 19">
  <img src="https://img.shields.io/badge/Python-Django%20%2B%20Ninja-092E20?logo=django" alt="Django + Django Ninja">
  <img src="https://img.shields.io/badge/PostgreSQL-Neon-4169E1?logo=postgresql&logoColor=fff" alt="PostgreSQL">
  <img src="https://img.shields.io/badge/Deploy-Vercel-000?logo=vercel" alt="Vercel">
</p>

---

## Tentang

**Trackademia** adalah web academic tracker yang membantu mahasiswa mengatur kehidupan kuliahnya: dari jadwal kelas,
deadline tugas, dokumen perkuliahan, sampai sesi belajar fokus. Semua data tersinkron dengan **Google Calendar** dan
**Google Drive**, dan di akhir semester mahasiswa mendapat rangkuman perjalanan belajarnya lewat **Semester Wrapped**.

Proyek ini dibuat sebagai **Project DDP**.

## Fitur

| Fitur | Deskripsi |
|---|---|
| 🔐 **Login SSO UI** | Masuk dengan akun SSO Universitas Indonesia; profil dan semester terisi otomatis dari angkatan. |
| 📊 **Dashboard** | Ringkasan tugas aktif, selesai, terlambat, dan deadline terdekat. |
| 📅 **Jadwal Kuliah** | Tampilan minggu, hari, dan per matkul; deteksi jadwal bentrok; statistik SKS; ekspor `.ics`; sinkron dua arah dengan Google Calendar. |
| ✅ **Tugas** | Tugas dengan subtugas dan progress, tingkat kesulitan, lampiran file, pengingat deadline, dan notifikasi. |
| 📁 **My File** | Simpan dokumen per matkul dan tipe, pratinjau PDF/DOCX/gambar, pencarian & filter, salinan otomatis ke Google Drive. |
| ⏱️ **Focus Timer** | Pomodoro yang bisa ditautkan ke tugas, mini-player melayang, pop-up Picture-in-Picture, dan suara latar fokus. |
| 🎁 **Semester Wrapped** | Rangkuman semester ala "story": tugas selesai, ketepatan waktu, jam paling produktif, total menit fokus, dan persona belajar. |
| ⚙️ **Pengaturan** | Tema terang/gelap/ikuti sistem, preferensi pengingat & jam tenang, Focus Timer, integrasi Google, ekspor data. |

## Teknologi

**Front-end** (`Trackademia/`)
- Next.js 16 + React 19 + TypeScript
- Tailwind CSS v4, shadcn/ui, Motion (animasi), three.js (shader landing page)

**Back-end** (`backend/`)
- Python + Django + Django Ninja (REST API, dokumentasi Swagger di `/api/docs`)
- PostgreSQL (Neon) untuk produksi, SQLite untuk pengembangan
- Integrasi Google Drive & Google Calendar (OAuth 2.0)
- Pytest untuk pengujian

## Arsitektur

```
Browser (Next.js)  ──HTTP/JSON──►  Django Ninja API  ──►  PostgreSQL
                                        │
                                        └──►  Google Drive & Google Calendar
```

Back-end dibagi per fitur (satu Django app per fitur), dan setiap fitur mengikuti pola berlapis yang sama:

```
api.py  →  schemas.py  →  services.py  →  models.py
(pintu masuk)  (cek data)    (logika)       (tabel database)
```

| Folder | Isi |
|---|---|
| `backend/core` | Autentikasi, schema dasar, utilitas waktu & semester |
| `backend/accounts` | User, login SSO UI, profil |
| `backend/catalog` | Mata kuliah, tipe dokumen, jenis pertemuan |
| `backend/myfile` | My File: upload, validasi, penyimpanan, thumbnail |
| `backend/schedule` | Jadwal Kuliah: bentrok, statistik, ekspor `.ics` |
| `backend/tasks` | Tugas, pengingat, notifikasi, Dashboard |
| `backend/focus` | Focus Timer & Semester Wrapped |
| `backend/integrations` | Google Drive & Google Calendar |

## Menjalankan secara lokal

**1. Back-end** (port 8000)

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate            # macOS/Linux: source .venv/bin/activate
pip install -r ../requirements.txt
python manage.py migrate
python manage.py runserver 8000
```

**2. Front-end** (port 3000)

```bash
cd Trackademia
npm install
npm run dev
```

Buka `http://localhost:3000`. Konfigurasi lingkungan (database, Google OAuth, SSO) dijelaskan di
[`backend/README.md`](backend/README.md).

## Tim

| Nama | Bagian |
|---|---|
| **Fada** | Landing Page, Jadwal Kuliah, My File |
| **Radit** | Task Management, Dashboard, Reminder, Focus Timer |
| **Dewa** | Login SSO UI & profil, Google Calendar sync, Semester Wrapped, Focus analytics |
