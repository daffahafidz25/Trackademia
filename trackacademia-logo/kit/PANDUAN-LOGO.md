# Trackademia — Panduan Logo (1 halaman)

## Ide
Huruf **A** (Academia) yang kaki kirinya berupa **anak tangga** — tiap anak tangga adalah satu semester yang
sudah dinaiki (Track). Satu detail khas: tangga berwarna kobalt.

## File utama (`kit/`)
| Kebutuhan | File |
|---|---|
| Logo utama (latar terang) | `trackademia-horizontal-color.svg` |
| Latar gelap | `trackademia-horizontal-reversed.svg` |
| Versi bertumpuk | `trackademia-stacked-*.svg` |
| Simbol saja | `trackademia-symbol-*.svg` |
| Wordmark saja | `trackademia-wordmark-*.svg` |
| Ukuran < 24 px | `trackademia-symbol-small.svg` (satu anak tangga tebal) |
| Ikon aplikasi | `trackademia-app-icon.svg` |
| Web (favicon, PWA) | `web/` + salin isi `web/head-snippet.html` ke `<head>` |

Varian warna: `color` · `reversed` · `black` · `white` · `mono-cobalt`.

## Warna
| Nama | HEX | Pakai untuk |
|---|---|---|
| Navy Ink | `#0B1530` | badan huruf A, kata "Track" (latar terang) |
| Cobalt | `#2563EB` | anak tangga, kata "ademia", latar ikon aplikasi |
| Sky Glow | `#38BDF8` | anak tangga & "ademia" di latar gelap |
| White | `#FFFFFF` | badan huruf & "Track" di latar gelap |

## Tipografi
Wordmark: **Plus Jakarta Sans** (lisensi OFL) — "Track" ExtraBold 800, "ademia" Medium 500, tracking −2 %.
Sudah dikonversi jadi path, jadi file logo tidak butuh font terpasang.

## Ruang kosong & ukuran minimum
- Ruang kosong di sekeliling logo minimal **setinggi satu anak tangga** (≈ 16 % tinggi simbol).
- Lockup horizontal minimal **120 px** lebar layar; simbol minimal **24 px** — di bawah itu pakai versi `small`.

## Jangan
- Mengubah warna anak tangga jadi warna lain di luar palet, atau menghapusnya.
- Memiringkan, memberi bayangan/gradien, atau mengubah proporsi simbol dan wordmark.
- Menaruh versi `color` di atas latar gelap/ramai — pakai `reversed` atau `white`.
- Mengetik ulang wordmark dengan font lain.

## Catatan
- Belum ada pengecekan merek dagang — lakukan sebelum dipakai publik.
- Sumber geometri bisa dibangun ulang: `.venv\Scripts\python build_kit.py`.
