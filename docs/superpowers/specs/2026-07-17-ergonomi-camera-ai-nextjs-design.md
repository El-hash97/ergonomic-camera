# Rebuild EPSD Sunter#2 Ergonomi Camera AI Assessment ke Next.js

**Tanggal:** 2026-07-17
**Status:** Disetujui, menunggu rencana implementasi
**Baseline:** commit `eb2031b` (kode vanilla JS asli)

## Ringkasan

Migrasi aplikasi asesmen ergonomi dari vanilla JS (3 file, ~1.130 baris) ke
Next.js dengan static export, disertai redesign UI/UX dan perbaikan bug.
Aplikasi tetap 100% client-side: pose detection di browser, data di IndexedDB,
bisa jalan offline.

Prinsip utama yang mengarahkan seluruh desain ini: **aplikasi tidak boleh
menampilkan angka yang tidak berdasar.** Dari 17 parameter, versi sekarang hanya
menghitung 5 dari pose (H1, H2, H4, B1, B2); 11 diisi `Math.random()`, dan 1
(H3) menyalin nilai H2 — semuanya disajikan sebagai hasil pengukuran. Versi baru
menghitung yang bisa dihitung, meminta ke penilai yang tidak bisa, dan menandai
dengan jelas yang belum tervalidasi.

## Kondisi saat ini

Aplikasi mendeteksi pose operator lewat webcam (MoveNet/TensorFlow.js),
menghitung 17 parameter ergonomi (H1–H9, B1–B2, F1–F4, E1–E2), memberi skor
risiko, dan menyimpan ke IndexedDB. Tujuh halaman: Home, Setup, Calibration,
Live Assessment, Results, History, Settings.

### Temuan yang harus diperbaiki

| # | Temuan | Lokasi | Dampak |
|---|--------|--------|--------|
| 1 | 11 dari 17 parameter diisi `Math.random()` | `app.js:350-396` | Hasil asesmen tidak bermakna |
| 1b | H3 menyalin nilai H2 | `app.js:339` | Dua parameter berbeda selalu identik |
| 2 | Skor akhir hanya dari frame terakhir | `app.js:265`, `app.js:521` | Postur buruk selama sesi tidak terekam |
| 3 | Threshold tidak urut menaik → cabang mati | `app.js:410-413` | H2/H3/H5/H7 salah kategori |
| 4 | Skor maksimum hardcode `/16`, sebenarnya 41 | `index.html:168` | Persentase & radar chart salah |
| 5 | Kalibrasi palsu (`markerPixelSize = 300`) | `app.js:700` | Semua nilai cm tidak akurat |
| 6 | Pose di-push tiap frame tanpa batas | `app.js:260` | Kebocoran memori |
| 7 | Canvas tidak diskalakan ke ukuran tampilan | `app.js:177-182` | Overlay skeleton meleset |
| 8 | Titik tengah H1 hardcode `320` | `app.js:324` | Salah di resolusi ≠ 640px |
| 9 | Settings tidak pernah dibaca | `app.js:112` | Resolusi/mirror/auto-save tak berefek |
| 10 | PDF = `window.print()`, CSV = `alert()` | `app.js:754`, `app.js:788` | Fitur ekspor tidak ada |
| 11 | Filter history tidak memfilter | `app.js:745` | Fitur filter tidak ada |
| 12 | Detail asesmen = `alert()` | `app.js:749` | Fitur detail tidak ada |
| 13 | Semua halaman di DOM, disembunyikan CSS | `app.js:55-63` | Tak bisa bookmark, Back rusak |

Temuan #3 patut dicatat: `H2: [85, 95, 75, 70, 105, 110]` dibaca oleh logika
`if (v < r[0]) ... else if (v < r[1]) ...`. Karena `75` dan `70` lebih kecil
dari `85`, cabang keempat dan kelima tidak akan pernah tercapai — bug ini lolos
karena array angka telanjang tanpa tipe.

## Stack

| Pilihan | Alasan |
|---------|--------|
| Next.js 16, App Router, `output: 'export'` | Static export → `out/`, jalan offline, tanpa server |
| TypeScript | Mencegah kelas bug #3; bentuk data (parameter, pose, asesmen) eksplisit |
| Tailwind CSS | Konsisten, tanpa 35 KB CSS lepas |
| Dexie | Ganti wrapper IndexedDB manual |
| Zustand | Ganti objek `state` global |
| TF.js + MoveNet via npm | CDN tanpa versi bikin app rusak diam-diam & tidak benar-benar offline |
| jsPDF | Export PDF sungguhan |

Batasan static export (Server Actions, Route Handlers, cookies, middleware)
tidak mengganggu karena aplikasi ini memang client-only.

## Arsitektur

Logika ergonomi dipisah total dari React dan dari kamera:

```
lib/ergonomics/
  parameters.ts   — metadata 17 parameter (nama, satuan, sumber data)
  thresholds.ts   — ★ satu-satunya tempat angka standar
  scoring.ts      — fungsi murni: nilai → kategori/risiko/poin
  aggregate.ts    — banyak frame → satu nilai final
lib/pose/
  detector.ts     — wrapper MoveNet
  geometry.ts     — fungsi murni: keypoint → sudut & jarak
  compute.ts      — pose → nilai parameter
lib/db/           — skema Dexie + repository
lib/export/       — csv.ts, pdf.ts
app/              — routing: /, /setup, /assessment, /results/[id], /history, /calibration, /settings
```

`scoring.ts` dan `geometry.ts` murni tanpa dependensi — bisa diuji tanpa kamera
dan tanpa browser. Logika penilaian adalah bagian yang paling tidak boleh salah,
dan sekarang justru yang paling tidak bisa diuji.

Setiap modul menjawab: apa yang dilakukan, bagaimana memakainya, apa
dependensinya. `scoring.ts` tidak tahu soal pose; `geometry.ts` tidak tahu soal
ergonomi; `detector.ts` tidak tahu soal skor.

## Isolasi threshold

`thresholds.ts` satu-satunya tempat angka standar hidup. Setiap entri wajib
menyebut asal-usul:

```ts
type Band = { max: number; category: 'A' | 'A1' | 'A2'; points: 0 | 1 | 2 | 3 };
type Provenance = 'UNVERIFIED' | { doc: string; page: number };
type ThresholdTable = { provenance: Provenance; bands: Band[] };

export const THRESHOLDS: Record<ParamCode, ThresholdTable> = {
  H2: { provenance: 'UNVERIFIED', bands: [ /* diisi dari dokumen standar */ ] },
};
```

Aturan yang mengikat:

1. **Validasi saat load** — `bands` wajib urut menaik berdasarkan `max`.
   Melanggar → error saat startup, bukan diam-diam salah seperti sekarang.
2. **Skor maksimum diturunkan dari tabel**, tidak pernah di-hardcode.
3. **`provenance: 'UNVERIFIED'` → UI menampilkan penanda "belum tervalidasi"**
   pada skor. Terlihat jelas, tidak disembunyikan.

Dokumen standar asli sedang dicari. Begitu ketemu: isi `bands`, ganti
`provenance` ke referensi dokumen, penanda hilang sendiri. Tanpa refactor.

Sampai itu terjadi, angka threshold yang ada dipertahankan tapi diurutkan
menaik agar logikanya jalan — dengan catatan eksplisit bahwa nilainya belum
tervalidasi terhadap standar mana pun.

## Sumber data per parameter

Tidak ada `Math.random()` di mana pun.

Ketujuh belas parameter terpetakan seluruhnya — tidak ada yang tertinggal:

| Sumber | Jumlah | Parameter | Perlakuan |
|--------|--------|-----------|-----------|
| `computed` | 6 | H2, H4, B1, B2, F1, F3 | Dihitung dari pose |
| `manual` | 9 | H1, H3, H5, H6, H7, H8, H9, E1, E2 | Diisi penilai lewat form |
| `deferred` | 2 | F2, F4 | Ditandai "belum tersedia" |

Alasan penurunan ke `manual`:

- **H1, H5, H6, H7, H8** — butuh tahu posisi benda kerja/tool. Kamera melihat
  tangan operator, tapi tidak tahu mana "benda kerja" dan mana "tool". Perlu
  object detection atau penandaan zona saat setup.
- **H3** — butuh tahu *kapan* operator sedang menarik/mendorong. Pose saja tidak
  membedakan mendorong dari sekadar mengangkat tangan. Versi sekarang
  menyiasatinya dengan menyalin H2, sehingga dua parameter berbeda selalu
  bernilai sama.
- **H9** — butuh deteksi jari. MoveNet berhenti di pergelangan tangan.
- **E1, E2** — MoveNet memberi posisi mata, bukan arah pandang. Butuh iris/gaze
  tracking (MediaPipe FaceMesh).

**F1, F3 dinaikkan ke `computed`** — jumlah langkah bisa dihitung dari keypoint
pergelangan kaki.

**F2, F4 (arah/rotasi saat mengambil)** jadi `deferred`, bukan `manual`: rotasi
badan sebenarnya terukur dari pose (sama seperti B1), tapi keduanya menuntut
rotasi *pada saat pengambilan* — dan tanpa tahu posisi benda/tool, momen itu
tidak bisa ditentukan. Begitu penandaan zona ada, keduanya naik ke `computed`.

Parameter `manual` bisa naik ke `computed` di kemudian hari dengan menambah
MediaPipe Hands/FaceMesh. Itu proyek terpisah, di luar ruang lingkup ini.

## Agregasi sesi

Skor akhir dihitung dari seluruh sesi, bukan frame terakhir.

**Default: persentil ke-95.** Bukan maksimum — supaya satu frame salah-deteksi
tidak merusak skor. Bukan rata-rata — karena risiko ergonomi soal postur
terburuk yang bertahan, bukan postur khas. Min/max/mean tetap disimpan dan
ditampilkan.

Cara agregasi ditaruh di `thresholds.ts` agar bisa disesuaikan kalau dokumen
standar menyebut lain.

Konsekuensi: yang disimpan **statistik berjalan + ring buffer 5 Hz**, bukan
setiap objek pose — sekaligus menutup kebocoran memori (#6).

Frame dengan `score` keypoint di bawah ambang tidak ikut agregasi, dan jumlah
frame yang dibuang ditampilkan sebagai indikator kualitas asesmen.

## UI/UX

Arah: **alat kerja pabrik, bukan dashboard SaaS.**

- Kontras tinggi, target sentuh besar — dipakai sambil berdiri, mungkin
  bersarung tangan.
- Status risiko terbaca dari jarak jauh.
- **Warna risiko selalu berpasangan dengan ikon dan label teks.** Sekitar 8%
  pria mengalami buta warna merah-hijau, dan ini lingkungan pabrik; mengandalkan
  hijau/merah saja tidak dapat diterima.
- Routing Next.js sungguhan → bisa di-bookmark, tombol Back browser jalan.
- Overlay skeleton diskalakan benar ke ukuran tampilan, menghormati setting
  mirror.
- Semua `alert()` diganti dialog inline.

## Ruang lingkup

### Termasuk

Migrasi Next.js + TypeScript; redesign UI/UX 7 halaman; perbaikan temuan #1–#13;
PDF export sungguhan; CSV export sungguhan; filter history berfungsi; halaman
detail asesmen; settings yang benar-benar dipakai; skor maksimum dari tabel;
titik tengah H1 dari lebar video; unit test untuk `scoring.ts`, `geometry.ts`,
`aggregate.ts`, dan validasi urutan `thresholds.ts`.

### Tidak termasuk

- **Kalibrasi marker sungguhan.** Yang sekarang palsu. Deteksi marker asli perlu
  ArUco/OpenCV.js — ruang lingkup tersendiri. Sementara: input rasio manual +
  panduan ukur di layar, ditandai jujur sebagai kalibrasi manual.
  **Catatan penting: tanpa kalibrasi benar, semua nilai `cm` tidak akurat.** Ini
  harus dibereskan, tapi setelah fondasi berdiri.
- MediaPipe Hands/FaceMesh untuk menaikkan parameter `manual` ke `computed`.
- Backend, login, sinkronisasi lintas perangkat.
- Perbandingan antar-asesmen, dashboard tren.

## Risiko

| Risiko | Mitigasi |
|--------|----------|
| Dokumen standar tak kunjung ketemu | Threshold terisolasi + penanda "belum tervalidasi"; aplikasi tetap berguna untuk parameter `computed` |
| Kalibrasi manual tidak akurat | Ditandai eksplisit di UI dan di hasil ekspor |
| MoveNet gagal di kondisi cahaya pabrik | Indikator kualitas (frame terbuang) + ambang confidence |
| Pengguna terbiasa 17 nilai otomatis | Parameter `manual` bukan kemunduran — yang otomatis sekarang adalah angka acak |

## Kriteria selesai

1. Ketujuh halaman berfungsi dengan routing sungguhan.
2. Tidak ada `Math.random()` di seluruh basis kode.
3. Skor akhir dari agregasi sesi, bukan frame terakhir.
4. `thresholds.ts` menolak `bands` yang tidak urut saat startup.
5. Skor maksimum diturunkan dari tabel.
6. PDF, CSV, filter, detail asesmen, settings benar-benar bekerja.
7. Overlay skeleton sejajar tepat, termasuk saat mirror aktif.
8. Sesi 10 menit tidak menumpuk pose tanpa batas.
9. Parameter `manual`/`deferred` dan skor `UNVERIFIED` ditandai jelas di UI.
10. `npm run build` menghasilkan `out/` yang jalan tanpa server.
