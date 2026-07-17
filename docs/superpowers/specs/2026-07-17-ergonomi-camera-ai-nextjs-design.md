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
lib/workspace/
  calibration.ts  — fungsi murni: dua titik + panjang nyata → rasio pixel/cm
  zones.ts        — fungsi murni: definisi zona, uji tangan-di-dalam-zona
  phase.ts        — fungsi murni: pose + zona → fase kerja (idle/ambil-benda/rakit/ambil-tool)
lib/ergonomics/
  compute.ts      — pose + zona + fase + kalibrasi → nilai 13 parameter
lib/db/           — skema Dexie + repository
lib/export/       — csv.ts, pdf.ts
app/              — routing: /, /setup, /calibration, /zones, /assessment,
                    /results/[id], /history, /settings
```

`compute.ts` pindah ke `lib/ergonomics/` karena ia menerjemahkan geometri
menjadi parameter ergonomi — ia perlu tahu soal H1/H2/F1, sedangkan `lib/pose/`
tidak boleh tahu apa-apa soal ergonomi.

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

### Mengapa zona wajib ada

Perhatikan nama parameternya: H1 "Jarak Pengambilan **Benda Kerja**", H4 "Jarak
Berdiri **Untuk Merakit**", F1 "Langkah **Saat Ambil Benda**", F3 "Langkah
**Saat Ambil Tool**". Semuanya menyebut **objek** ("benda kerja", "tool") atau
**fase kerja** ("saat ambil", "untuk merakit").

Kamera hanya melihat tubuh operator. Ia tidak tahu di mana bin part, tidak tahu
yang mana tool, tidak tahu kapan operator mengambil versus merakit. **Tanpa
informasi itu, hanya B1 dan B2 yang murni terhitung dari pose — 2 dari 17.**

Penandaan zona menutup tepat celah itu. Zona memberi tahu **di mana**;
kedekatan tangan ke zona memberi tahu **kapan**. Karena itu zona dan kalibrasi
adalah inti produk ini, bukan pekerjaan tunda.

### Pemetaan akhir

Ketujuh belas parameter terpetakan seluruhnya:

| Sumber | Jumlah | Parameter | Perlakuan |
|--------|--------|-----------|-----------|
| `computed` | 13 | H1, H2, H4, H5, H6, H7, H8, B1, B2, F1, F2, F3, F4 | Dihitung dari pose + zona |
| `manual` | 4 | H3, H9, E1, E2 | Diisi penilai lewat form |

B1 dan B2 tidak butuh zona — keduanya murni postur. Sebelas lainnya butuh zona
dan kalibrasi.

Empat yang tetap `manual`, masing-masing dengan halangan berbeda yang tidak
teratasi oleh zona:

- **H3** — butuh deteksi fase menarik/mendorong. Pose tidak membedakan mendorong
  dari sekadar mengangkat tangan. Versi lama menyiasatinya dengan menyalin nilai
  H2, sehingga dua parameter berbeda selalu identik.
- **H9** — butuh deteksi jari. MoveNet berhenti di pergelangan tangan.
- **E1, E2** — MoveNet memberi posisi mata, bukan arah pandang. Butuh iris/gaze
  tracking (MediaPipe FaceMesh).

Tidak ada `Math.random()` di mana pun, dan tidak ada kategori `deferred`.

### Formula juga belum tervalidasi

Zona menjadikan ke-13 parameter itu **bisa** dihitung, tapi *rumus persisnya*
punya masalah asal-usul yang sama seperti threshold. Contoh: H1 "Jarak
Pengambilan Benda Kerja" — apakah diukur dari pergelangan tangan, dari bahu,
atau dari garis tengah badan? Ke pusat zona atau ke tepi terdekatnya? Jarak
horizontal saja atau euclidean?

Pilihan berbeda menghasilkan angka berbeda, dan hanya dokumen standar yang bisa
memutuskannya. Tanpa dokumen itu, rumus yang saya tulis adalah tebakan yang
masuk akal — bukan kebenaran.

Mitigasinya sama seperti threshold: setiap rumus di `compute.ts` mencantumkan
asumsinya secara eksplisit dan diberi `provenance`. Selama `UNVERIFIED`, UI
menandai skornya sebagai belum tervalidasi. Jadi penanda "belum tervalidasi" itu
mencakup **dua** hal: angka ambangnya dan cara mengukurnya.

Parameter `manual` bisa naik ke `computed` di kemudian hari dengan menambah
MediaPipe Hands/FaceMesh. Itu proyek terpisah, di luar ruang lingkup ini.

## Kalibrasi

Versi lama palsu: `markerPixelSize = 300` di-hardcode ([app.js:700](app.js:700)),
kamera menyala tapi tidak ada deteksi marker sama sekali.

**Pendekatan: kalibrasi dua titik manual.** Operator menunjukkan benda berukuran
pasti (penggaris, part berukuran diketahui), mengklik dua titik pada frame beku,
lalu mengetik panjang aslinya dalam cm. Rasio = jarak pixel ÷ panjang cm.

ArUco/OpenCV.js **ditolak**: menambah dependensi ~2 MB, bisa gagal karena
pencahayaan pabrik, dan otomatisasi yang diberikannya tidak sepadan — kalibrasi
hanya dilakukan sekali per penempatan kamera, bukan tiap asesmen.

Rasio tersimpan bersama asesmen. **Asesmen tanpa kalibrasi tidak boleh dimulai** —
semua nilai cm bergantung padanya. Ini gate, bukan peringatan.

Batasan yang harus dinyatakan jujur di UI dan di hasil ekspor: kalibrasi ini
berlaku pada satu bidang sejajar kamera. Gerakan mendekat/menjauh dari kamera
menimbulkan galat perspektif yang tidak dikoreksi.

## Zona kerja

Setelah kalibrasi, penilai menandai zona pada frame beku dengan menggambar
kotak, lalu memberinya label:

| Zona | Dipakai oleh |
|------|-------------|
| `part_bin` — tempat benda kerja | H1, H2, F1, F2 |
| `assembly` — titik rakit | H4, H5, B1, B2 |
| `tool` — tempat tool | H6, H7, H8, F3, F4 |

Zona tersimpan bersama asesmen, sehingga hasil lama tetap bisa ditafsirkan
ketika tata letak lini berubah.

## Deteksi fase kerja

Fase ditentukan dari zona mana yang sedang disentuh pergelangan tangan:

```ts
type Phase = 'idle' | 'picking_part' | 'assembling' | 'picking_tool';
```

Pergelangan tangan (kiri atau kanan, mana pun yang `score`-nya memadai) di dalam
batas zona + margin → fase sesuai zona itu. Tidak di zona mana pun → `idle`.

Fase inilah yang membuat parameter berbasis peristiwa bisa dihitung: F1 (langkah
saat ambil benda) adalah langkah yang terjadi selama fase `picking_part`; F2
adalah rotasi badan selama fase itu. Tanpa fase, keduanya hanya "total langkah"
dan "rotasi rata-rata" — parameter yang berbeda.

Untuk mencegah fase berkedip di batas zona, transisi fase memakai histeresis:
fase baru hanya berlaku setelah bertahan minimal 3 frame berturut-turut.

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

Migrasi Next.js + TypeScript; redesign UI/UX; perbaikan temuan #1–#13;
**kalibrasi dua titik sungguhan**; **penandaan zona kerja**; **deteksi fase
kerja**; 13 parameter `computed` + 4 `manual`; PDF export sungguhan; CSV export
sungguhan; filter history berfungsi; halaman detail asesmen; settings yang
benar-benar dipakai; skor maksimum dari tabel; titik tengah H1 dari lebar video;
unit test untuk `scoring.ts`, `geometry.ts`, `aggregate.ts`, `calibration.ts`,
`zones.ts`, `phase.ts`, dan validasi urutan `thresholds.ts`.

Halaman bertambah dari 7 menjadi 8 — `/zones` adalah layar baru untuk menandai
zona.

### Tidak termasuk

- **Kalibrasi otomatis berbasis marker (ArUco/OpenCV.js).** Kalibrasi dua titik
  manual sudah memadai; lihat bagian Kalibrasi.
- **Koreksi perspektif.** Kalibrasi berlaku pada satu bidang sejajar kamera.
- MediaPipe Hands/FaceMesh untuk menaikkan H9/E1/E2 dari `manual` ke `computed`.
- Deteksi fase menarik/mendorong untuk menaikkan H3.
- Backend, login, sinkronisasi lintas perangkat.
- Perbandingan antar-asesmen, dashboard tren.

## Risiko

| Risiko | Mitigasi |
|--------|----------|
| Dokumen standar tak kunjung ketemu | Threshold terisolasi + penanda "belum tervalidasi"; aplikasi tetap berguna untuk parameter `computed` |
| Galat perspektif pada kalibrasi satu bidang | Dinyatakan jujur di UI & ekspor; panduan penempatan kamera tegak lurus |
| Penandaan zona salah → 11 parameter salah | Pratinjau zona pada frame beku; zona tersimpan bersama asesmen agar bisa diaudit |
| Fase berkedip di batas zona | Histeresis 3 frame |
| MoveNet gagal di kondisi cahaya pabrik | Indikator kualitas (frame terbuang) + ambang confidence |
| Pengguna terbiasa 17 nilai otomatis | 13 tetap otomatis; 4 sisanya memang tak terjangkau kamera, dan yang "otomatis" sekarang adalah angka acak |
| Setup jadi lebih panjang (kalibrasi + zona) | Keduanya sekali per penempatan kamera, bukan tiap asesmen; tersimpan dan dipakai ulang |

## Kriteria selesai

1. Kedelapan halaman berfungsi dengan routing sungguhan.
2. Tidak ada `Math.random()` di seluruh basis kode.
3. Skor akhir dari agregasi sesi, bukan frame terakhir.
4. `thresholds.ts` menolak `bands` yang tidak urut saat startup.
5. Skor maksimum diturunkan dari tabel.
6. PDF, CSV, filter, detail asesmen, settings benar-benar bekerja.
7. Overlay skeleton sejajar tepat, termasuk saat mirror aktif.
8. Sesi 10 menit tidak menumpuk pose tanpa batas.
9. Parameter `manual` dan skor `UNVERIFIED` ditandai jelas di UI.
10. `npm run build` menghasilkan `out/` yang jalan tanpa server.
11. Kalibrasi dua titik menghasilkan rasio pixel/cm yang benar; asesmen tanpa
    kalibrasi tertolak.
12. Zona tersimpan bersama asesmen dan tergambar ulang saat hasil dibuka.
13. Fase kerja berubah sesuai zona yang disentuh tangan, dengan histeresis 3
    frame.
14. Ketigabelas parameter `computed` menghasilkan nilai dari pose + zona, bukan
    konstanta.
