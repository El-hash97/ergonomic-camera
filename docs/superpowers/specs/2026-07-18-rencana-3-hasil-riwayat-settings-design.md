# Rencana 3: Hasil, Riwayat, Pengaturan, Ekspor

**Tanggal:** 2026-07-18
**Status:** Disetujui, menunggu rencana implementasi
**Melanjutkan dari:** [2026-07-17-ergonomi-camera-ai-nextjs-design.md](2026-07-17-ergonomi-camera-ai-nextjs-design.md) (spec induk), [2026-07-18-rencana-2-kamera-pose-design.md](2026-07-18-rencana-2-kamera-pose-design.md) (Rencana 2, selesai — lihat `docs/superpowers/plans/2026-07-18-rencana-2-kamera-pose.md`)

## Ringkasan

Rencana 1 membangun logika ergonomi murni. Rencana 2 menyambungkannya ke
kamera dan MoveNet, menghasilkan aplikasi yang bisa mengambil satu asesmen
utuh dan menyimpannya — tapi hasilnya hanya bisa dilihat lewat DevTools
IndexedDB, tidak ada tampilan, tidak ada ekspor, tidak ada riwayat.

Rencana 3 menutup siklus itu: halaman hasil, riwayat dengan filter,
pengaturan kamera, dan ekspor PDF/CSV sungguhan — melengkapi temuan #9–#12
dari spec induk yang belum tersentuh sejak awal proyek.

## Keputusan yang mendasari rencana ini

Empat keputusan diambil lewat brainstorming sebelum rencana ini ditulis:

1. **`/results` (dengan `?id=` sebagai query param) adalah satu-satunya halaman hasil**, dipakai baik saat
   asesmen baru selesai (redirect langsung dari `/assessment`, menggantikan
   layar konfirmasi generik yang sekarang) maupun saat dibuka dari
   `/history`. Tidak ada halaman "detail asesmen" terpisah — satu sumber
   kebenaran untuk tampilan hasil.
2. **Radar chart digambar sebagai SVG murni, tanpa pustaka charting baru.**
   Proyek ini sudah dua kali kena masalah dependensi pihak ketiga untuk
   kebutuhan visual/ML (insiden `@mediapipe/pose`, Rencana 2) — menghindari
   dependensi baru untuk kebutuhan yang bisa dipenuhi dengan SVG langsung
   adalah pilihan sadar, bukan keterbatasan.
3. **PDF berisi tabel + ringkasan saja, tanpa gambar radar chart.**
   Merasterisasi SVG jadi gambar butuh langkah/dependensi tambahan yang
   sengaja dihindari sesuai keputusan #2.
4. **Mengubah resolusi kamera di `/settings` menampilkan peringatan
   kalibrasi ulang**, bukan pemblokiran otomatis. Kalibrasi (`pxPerCm`)
   dihitung dari resolusi native video saat itu — resolusi berbeda berarti
   kepadatan pixel-per-cm berbeda, sehingga kalibrasi lama jadi tidak
   akurat. Assessor tetap bisa menunda kalibrasi ulang, tapi konsekuensinya
   dinyatakan jujur di UI.

## Komponen baru

```
lib/ergonomics/
  recommendations.ts    — murni: ParamScore[] → daftar rekomendasi teks
lib/settings/
  settings-repo.ts        — baca/simpan { mirror, resolution } di localStorage
lib/export/
  csv.ts                    — murni: StoredAssessment → string CSV
  pdf.ts                     — StoredAssessment → Blob PDF (jsPDF + jspdf-autotable)
components/
  RadarChart.tsx              — SVG murni, 17 sumbu, tanpa dependensi baru
app/
  results/page.tsx             — halaman hasil tunggal (baru selesai ATAU dari riwayat), id via ?id= query param
  history/page.tsx              — tabel semua asesmen + 4 filter
  settings/page.tsx              — mirror + resolusi kamera + peringatan kalibrasi ulang
```

**Koreksi teknis (ditemukan saat menyusun rencana implementasi):** rute awalnya
dirancang sebagai `/results/[id]` (dynamic route segment Next.js). Ini
**tidak kompatibel** dengan `output: 'export'` (static export, keputusan
arsitektur sejak Rencana 1) — static export mewajibkan
`generateStaticParams()` mendaftarkan semua kemungkinan `id` saat build,
padahal ID asesmen dibuat pengguna saat runtime (auto-increment, tak
terbatas). Ini lolos di `npm run dev` (tidak menegakkan batasan static
export) tapi gagal di `npm run build` — pola yang sama seperti insiden
`@mediapipe/pose` di Rencana 2. Diperbaiki: `/results` jadi rute statis
biasa, `id` dibaca lewat `useSearchParams()` (`?id=123`), bukan path
segment.

Modul yang dimodifikasi:
- `app/assessment/page.tsx` — layar "Asesmen Tersimpan" generik dihapus;
  `handleStop` langsung `router.push('/results/${id}')` setelah `pose.stop()`
  selesai.
- `hooks/usePoseAssessment.ts` — `drawOverlay` menerima parameter `mirror`
  dari `settings-repo.ts`; `getUserMedia` constraints memakai `resolution`
  dari settings alih-alih hardcode `1280x720`.
- `app/calibration/page.tsx`, `app/zones/page.tsx` — `getUserMedia`
  constraints juga memakai `resolution` dari settings, demi konsistensi
  dengan resolusi yang dipakai saat asesmen berjalan.

## `/results` — satu halaman, dua jalur masuk

`id` dibaca dari query string (`useSearchParams().get('id')`), dipakai memanggil `getAssessment(id)`
(`lib/db/repository.ts`, Rencana 1 — sudah ada, belum pernah dipakai UI).

Isi halaman:
- Header: nama/ID operator, departemen, tanggal, durasi.
- Badge skor total + level risiko. **Warna selalu berpasangan ikon dan
  label teks** — prinsip aksesibilitas dari spec induk (≈8% pria buta
  warna merah-hijau), bukan detail kosmetik.
- **Penanda "Belum Tervalidasi"** yang jelas dan tidak bisa diabaikan,
  karena `unverified: true` tersimpan di setiap `StoredAssessment`
  (Rencana 2) selama `provenance` threshold masih `UNVERIFIED` — prinsip
  inti proyek sejak Rencana 1: aplikasi tidak boleh menyajikan angka yang
  tidak berdasar tanpa menandainya.
- Tabel 17 parameter: kode, nama, nilai, satuan, kategori, poin, risiko.
- Radar chart SVG (lihat bagian berikutnya).
- Daftar rekomendasi dari `recommendations.ts`.
- Tombol "Unduh PDF" dan "Unduh CSV".
- Tautan kembali ke `/history`.

Jalur dari `/assessment`: `router.push('/results/${id}')` langsung setelah
`stop()` mengembalikan id. Jalur dari `/history`: klik baris → link ke
`/results/${id}`. Keduanya me-render komponen yang persis sama.

## Radar chart

`components/RadarChart.tsx`: komponen presentasional murni, menerima
`ParamScore[]`, mengembalikan `<svg>`. 17 sumbu (satu per kode parameter).

**Normalisasi per-parameter, bukan seragam.** App vanilla lama memakai
`100 - points*25` untuk semua parameter — ini salah karena skala poin
maksimum tiap parameter berbeda (band H bisa sampai 3 poin, band B/F/E
sampai 2 poin, per `THRESHOLDS` Rencana 1). Rencana ini memperbaikinya:
nilai tiap sumbu = `100 - (points / maxPointsUntukKodeIni) * 100`, dihitung
dari band tertinggi kode itu di `THRESHOLDS`. Bug ini lolos dari Rencana 1
karena radar chart belum pernah dibangun sampai sekarang.

## Ekspor

- **`lib/export/csv.ts`** — fungsi murni `assessmentToCsv(a: StoredAssessment): string`,
  testable dengan Vitest persis seperti `finalize.ts` (Rencana 2): beri
  `StoredAssessment` sintetis, cek string CSV yang dihasilkan.
- **`lib/export/pdf.ts`** — `assessmentToPdf(a: StoredAssessment): Blob`,
  memakai `jsPDF` + `jspdf-autotable` (npm, terverifikasi lewat Context7 —
  bukan CDN, konsisten dengan disiplin dependensi proyek ini sejak insiden
  `@mediapipe/pose`). Isi: header teks (operator/tanggal/skor/risiko),
  tabel 17 parameter via `autoTable`, daftar rekomendasi sebagai teks.
  Tidak menyertakan gambar radar chart (keputusan #3).
- Tidak di-TDD untuk bagian yang menyentuh `Blob`/download browser
  (`URL.createObjectURL`, elemen `<a download>`) — pola yang sama seperti
  Rencana 2: logika transformasi data diuji, sisi browser diverifikasi
  manual.

## `/history`

Tabel dari `getAllAssessments()` (Rencana 1, sudah urut terbaru dulu, belum
pernah dipakai UI). Empat filter, semua di sisi klien (data sudah termuat
penuh dari IndexedDB — realistis untuk skala satu lini pabrik, tidak perlu
paginasi/query bertingkat untuk rencana ini):

| Filter | Kontrol |
|---|---|
| Operator | Input teks bebas, cocok terhadap `operatorId` atau `operatorName` |
| Level risiko | Dropdown: semua / Optimal / Light Risk / Medium Risk / High Risk |
| Rentang tanggal | Dua input tanggal (dari–sampai) |
| Departemen | Dropdown, terisi dari nilai `department` unik yang ada di data |

Tiap baris tabel: tanggal, operator, departemen, skor, level risiko (warna
+ ikon + label, sama seperti `/results`), tautan ke `/results/${id}`.

## `/settings`

Dua setting, tersimpan di `localStorage` lewat `lib/settings/settings-repo.ts`
(bukan Dexie — ini konfigurasi aplikasi global, bukan data per-asesmen yang
perlu di-query/filter):

```ts
interface AppSettings {
  mirror: boolean;
  resolution: '1280x720' | '1920x1080';
}
```

- **Mirror kamera**: toggle, dikonsumsi `usePoseAssessment.ts`'s
  `drawOverlay()` (parameter yang sudah disiapkan tempatnya sejak Rencana 2
  tapi belum pernah diisi) dan halaman `/calibration`/`/zones` untuk
  pratinjau video yang konsisten.
- **Resolusi kamera**: dropdown, dikonsumsi `getUserMedia` constraints di
  `usePoseAssessment.ts`, `/calibration`, `/zones`. **Mengubah nilai ini
  menampilkan peringatan**: "Mengubah resolusi membuat kalibrasi
  tersimpan tidak akurat. Kalibrasi ulang?" dengan tombol langsung ke
  `/calibration` — tidak memblokir, tapi tidak disembunyikan.

## Perbaikan bug yang termasuk di rencana ini

- **#9** — settings kamera (resolusi, mirror) benar-benar dipakai oleh
  `usePoseAssessment.ts` dan halaman kamera, bukan tersimpan tanpa efek.
- **#10** — PDF sungguhan (bukan `window.print()`), CSV sungguhan (bukan
  `alert()`).
- **#11** — filter riwayat benar-benar memfilter (bukan `loadHistory()`
  tanpa efek).
- **#12** — detail asesmen sungguhan (bukan `alert()`).
- **Bug radar chart baru** (ditemukan saat menulis spec ini): normalisasi
  seragam `points*25` dari app lama salah karena skala poin per-parameter
  berbeda — diperbaiki lewat normalisasi per-parameter di atas.

## Ruang lingkup

### Termasuk

`recommendations.ts`; `settings-repo.ts`; `csv.ts`; `pdf.ts`;
`RadarChart.tsx`; halaman `/results` (query param `?id=`), `/history`, `/settings`;
modifikasi `app/assessment/page.tsx` (hapus layar konfirmasi generik,
redirect ke `/results?id=`); modifikasi `usePoseAssessment.ts` dan halaman
kamera untuk memakai `mirror`/`resolution` dari settings; perbaikan temuan
#9–#12; perbaikan bug normalisasi radar chart.

### Tidak termasuk

- Paginasi/infinite-scroll di `/history` — realistis untuk skala satu lini
  pabrik saat ini; jadi pertimbangan kalau volume data jadi masalah nyata.
- Perbandingan antar-asesmen, dashboard tren (sudah dinyatakan di luar
  lingkup sejak spec induk).
- Tombol hapus cache/riwayat dan reset konfigurasi workspace di
  `/settings` — dipertimbangkan saat brainstorming, sengaja tidak dipilih
  untuk rencana ini.
- Backend/login/sinkronisasi lintas perangkat (di luar lingkup sejak spec
  induk).

## Risiko

| Risiko | Mitigasi |
|---|---|
| Kalibrasi jadi tidak akurat setelah resolusi diubah | Peringatan eksplisit + tautan langsung ke `/calibration` saat resolusi diubah di `/settings` |
| Radar chart SVG kustom kurang matang dibanding pustaka charting | Cukup untuk 17 sumbu statis, tanpa animasi/interaksi kompleks; risiko dependensi pihak ketiga (sudah terjadi 2×) dinilai lebih besar dari keterbatasan ini |
| PDF tanpa radar chart terasa kurang lengkap bagi sebagian pengguna | Data lengkap tetap ada di tabel; radar chart tetap terlihat di layar `/results` sebelum unduh |
| `localStorage` untuk settings tidak tersinkron lintas perangkat/browser | Sudah dinyatakan di luar lingkup proyek (tidak ada sinkronisasi lintas perangkat sejak spec induk) — konsisten, bukan regresi |

## Kriteria selesai

1. `router.push('/results/${id}')` terjadi otomatis setelah `stop()` di
   `/assessment`, tanpa layar konfirmasi generik lagi.
2. `/results?id=` menampilkan data lengkap (header, badge, penanda belum
   tervalidasi, tabel 17 parameter, radar chart, rekomendasi) untuk id yang
   valid, baik diakses langsung maupun lewat `/history`.
3. Radar chart menormalisasi tiap sumbu terhadap `maxPoints`-nya sendiri,
   bukan skala seragam.
4. Tombol "Unduh PDF" menghasilkan file PDF sungguhan berisi tabel data;
   "Unduh CSV" menghasilkan file CSV sungguhan yang bisa dibuka spreadsheet.
5. `/history` menampilkan semua asesmen tersimpan, dan keempat filter
   (operator, level risiko, rentang tanggal, departemen) masing-masing
   benar-benar mengubah baris yang ditampilkan.
6. `/settings` menyimpan mirror+resolusi ke `localStorage`; mengubah
   resolusi menampilkan peringatan kalibrasi ulang.
7. Overlay skeleton di `/assessment` mengikuti setting mirror; kamera di
   `/assessment`, `/calibration`, `/zones` memakai resolusi dari settings.
8. `recommendations.ts` dan `csv.ts` punya unit test Vitest yang lolos.
