# Trackademia · Frontend

Front end vanilla (HTML + CSS + JS, tanpa build step) hasil port dari **Trackademia-Prototype-v7**. Tampilan dan perilaku mengikuti prototype (Dashboard, Tugas, Focus Timer, drawer detail/edit tugas, pengingat, notifikasi, mode gelap/terang). Fitur My File sudah dihapus.

## Struktur
```
frontend/
├─ index.html
├─ css/styles.css        # semua gaya dari prototype
└─ js/
   ├─ config.js          # API_BASE & MODE
   ├─ api.js             # satu-satunya tempat yang bicara ke backend
   ├─ mock-data.js       # data demo (hanya dipakai mode demo)
   └─ app.js             # logika UI
```

## Menjalankan
Sajikan folder `frontend/` lewat HTTP (jangan buka lewat file://), misalnya:
```
cd frontend && python3 -m http.server 8080
```
Lalu atur `js/config.js`:
- Backend satu origin (backend yang menyajikan `frontend/`): `API_BASE: '/api'`
- Backend beda port: `API_BASE: 'http://localhost:4000/api'` (backend perlu mengizinkan CORS)

Jika backend tidak terdeteksi, aplikasi otomatis masuk **mode demo** (data tersimpan di localStorage browser). Reset demo: `localStorage.removeItem('trackademia.mock.v1')`.

## Kontrak API yang diasumsikan (ubah di `js/api.js` bila berbeda)
| Method | Path | Keterangan |
|---|---|---|
| GET | `/me` | `{name, major}` |
| GET | `/subjects` | `[{name, color}]` |
| GET/POST | `/tasks` | `{id, title, subject, level: easy\|medium\|hard, deadline (ISO), reminder, subtasks:[{title, done}], attachments:[{id, name, size}]}` |
| GET/PUT/DELETE | `/tasks/:id` | |
| POST | `/tasks/:id/files` | multipart, field `file` |
| DELETE | `/tasks/:id/files/:fileId` | |
| GET/PUT | `/settings/reminders` | `{auto:{72,24,6}, custom_hours:[], daily_time, in_app, browser}` |
| GET/POST | `/notifications` | `{id, icon, color, message, created_at, read}` |
| POST | `/notifications/read-all` | |
| DELETE | `/notifications/:id` | |

Respons boleh dibungkus `{data: ...}`. Token opsional dibaca dari `localStorage['trackademia.token']` (header Bearer).
