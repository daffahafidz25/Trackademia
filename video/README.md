# Trackademia — launch film v3 (±97,5 dtk, 1920×1080, 30 fps, voice over ElevenLabs)

Video dibuat sebagai kode: `video.html` adalah satu timeline deterministik (`seek(T)`),
dirender per frame dengan Edge (Playwright) lalu di-encode ke MP4 (H.264 + AAC) lewat WebCodecs.
Audio (musik prosedural cinematic + groove 124 BPM, SFX, voice over, ducking) dirender dengan
`OfflineAudioContext` di `video.html` (`renderAudio`).

| File | Isi |
|---|---|
| `video.html` | HASIL GABUNGAN `v3/*.html` — jangan edit langsung (buka `video.html?play` untuk pratinjau, `?t=40` untuk lompat) |
| `v3/` | Sumber v3: `a-core` (util, tabel VO, teks kinetik `K`, maskot, komponen), `b-act1` (masalah), `c-act2` (logo + orbit), `d-demo` (demo full-screen), `e-end` (penutup), `f-audio` (musik, SFX, mix) |
| `vo-el/` | Voice over ElevenLabs `v01..v17.mp3` (dipakai render) |
| `measure-vo.mjs` | Ukur durasi + segmen bicara tiap mp3 → isi tabel `VO` di `v3/a-core.html` |
| `video-v2.html` | Versi v2 (VO Piper) sebagai cadangan |
| `vo.py` | Voice over Piper (offline) → `vo/v01..v18.wav` + `vo/vo.json` (durasi) |
| `capture.mjs` | Ambil screenshot ASLI aplikasi (akun demo) → `assets/app-dark/` |
| `render.mjs` | `node render.mjs stills out.png 12 40` (cek frame) · `node render.mjs full` (render penuh) |
| `encode.html` | Encoder MP4 (mp4-muxer) |
| `verify.mjs` | Cek MP4: durasi, resolusi, audio, beberapa frame |
| `parts/` | Sumber blok demo/audio yang sudah digabung ke `video.html` (referensi) |

Hasil: `trackademia-launch.mp4` + `trackademia-sfx.wav` (mix audio lengkap: musik + SFX + VO).

## Voice over (v2, Piper — tidak dipakai v3)
1. `python -m venv .venv-tts` lalu `.venv-tts\Scripts\pip install piper-tts`
2. Unduh suara `en_US-ryan-high` (`.onnx` + `.onnx.json`, ±120 MB) ke `tts-voices/`
3. `.venv-tts\Scripts\python vo.py` — teks per baris ada di `vo.py`.
   Kalau durasi baris berubah banyak, sesuaikan `VO_T` (waktu mulai) dan `WARP` (time-warp visual) di `video.html`.

## Render ulang
Bangun `video.html` dari bagian v3 (Git Bash):
`cat v3/a-core.html v3/b-act1.html v3/c-act2.html v3/d-demo.html v3/e-end.html v3/f-audio.html > video.html`

Kalau VO diganti: taruh mp3 baru di `vo-el/`, jalankan `node measure-vo.mjs`, lalu sesuaikan waktu mulai di tabel `VO`
(`v3/a-core.html`) dan batas scene. Folder VO lain bisa dipakai dengan env `VO_DIR`.

Hapus folder `frames/` dulu (frame yang sudah ada dilewati), lalu `node render.mjs full`.

Ambil ulang screenshot: jalankan front-end (:3000) dan backend (:8000) dengan DB demo baru
(`DATABASE_URL=sqlite:///…/video/.demo-db/video.db`), lalu `node capture.mjs dark`.
