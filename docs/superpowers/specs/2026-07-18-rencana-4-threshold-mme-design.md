# Rencana 4: Threshold Ergonomi Asli dari Dokumen MME

## Latar Belakang

Sejak Rencana 1, seluruh 17 ambang batas (threshold) parameter ergonomi
ditandai `provenance: 'UNVERIFIED'` karena dokumen standar aslinya tidak
pernah ditemukan. Setiap skor di `/results`, PDF, CSV, dan `/history`
menampilkan peringatan "Belum Tervalidasi" karena alasan ini.

User kini memberikan dokumen sumber asli: `translate ergonomic sheet.xls`
(format Excel 97-2003 lama, dibaca via `xlrd`), berisi 9 sheet. Sheet
**`MME_S1-1`** (22 baris x 9 kolom) adalah sumber utama — memakai kode
parameter H1-H9, B1-B2, F1-F4, E1-E2 yang **identik** dengan
`lib/ergonomics/parameters.ts`, dengan band kategori A/A1/A2 bertingkat 5
level per parameter (bukan 4 seperti model saat ini).

Sheet lain (`MME_S1-2`, `MME_S2-1`, `MME_S2-2`, dan variasinya) adalah
template pencatatan/skoring kosong dengan satuan berbeda (mm, bukan cm) dan
penomoran berbeda (1-21, bukan kode H/B/F/E) — dikonfirmasi user **bukan**
acuan untuk pekerjaan ini, diabaikan.

## Tujuan

1. Ganti threshold 15 dari 17 parameter (semua kecuali E1, E2) dengan data
   asli dari `MME_S1-1`, ubah `provenance` dari `'UNVERIFIED'` menjadi
   kutipan dokumen nyata.
2. Perbaiki arsitektur `Band`/`ThresholdTable` yang saat ini **tidak bisa**
   merepresentasikan parameter "lembah" (nilai terlalu rendah ATAU terlalu
   tinggi sama-sama buruk) — ditemukan saat transkripsi bahwa H2, H3, H5, H7
   berbentuk lembah, bukan menaik satu arah seperti H1/H4/H6/H8/H9.
3. Naikkan skala poin per-parameter dari 4 level (0-3) ke 5 level (0-4),
   sesuai data sumber.
4. Perbaiki bug lama: `riskLevelForPoints` dipakai untuk skor SATU parameter
   (skala kecil) dan skor TOTAL 17 parameter (skala besar) dengan cutoff
   yang sama, membuat status risiko keseluruhan nyaris selalu "High Risk".
5. Ubah status "Belum Tervalidasi" dari satu flag per-asesmen menjadi
   penanda per-parameter, karena sekarang sebagian parameter tervalidasi
   dan sebagian (E1, E2, H8) tidak.

## Sumber Data & Provenance

Dokumen asli disalin ke repo di
`docs/reference/mme-ergonomic-standard.xls` (bukti sumber, bukan hanya
disebut dari path lokal user) agar `provenance` bisa mengutip path nyata
dalam repo. Tipe `Provenance` diubah:

```ts
export type Provenance = 'UNVERIFIED' | { doc: string; sheet: string; row: number };
```

(field `page: number` yang lama diganti `sheet`+`row` karena sumbernya
spreadsheet, bukan dokumen berhalaman.)

Setiap threshold yang diperbarui memakai:
```ts
{ doc: 'docs/reference/mme-ergonomic-standard.xls', sheet: 'MME_S1-1', row: <n> }
```

## Transkripsi Lengkap per Parameter

Baris merujuk ke baris 0-index di sheet `MME_S1-1` (baris 5 = H1, dst,
persis seperti dibaca dari file).

### Kelompok "menaik satu arah, jarak" (breakpoint 50/60/70/80 cm)
**H1 (baris 5), H4 (baris 8), H6 (baris 10)** — pola identik:
`<50→0, 50.1-60→1, 60.1-70→2, 70.1-80→3, >80.1→4`

⚠️ **H1 kolom level-1 kosong di sumber** (cuma spasi). Diisi `50.1-60`
lewat interpolasi dari pola H4/H6 (bukan data literal sumber) — ditandai
komentar eksplisit di kode, bukan diam-diam disamakan.

### Kelompok "menaik satu arah, sudut" (breakpoint 5/45/90/135°)
**B1 (baris 14), F2 (baris 17), F4 (baris 19)** — pola identik:
`0-5°→0, 6-45°→1, 46-90°→2, 91-135°→3, >136°→4`

**B2 (baris 15)** — 3 level pertama sama (0-5°→0, 6-45°→1, 46-90°→2), tapi
2 level terakhir di sumber berupa deskripsi kualitatif ("membungkuk+sedikit
jongkok", "membungkuk+jongkok"), bukan rentang sudut — butuh deteksi sudut
lutut yang belum ada di `FrameComputer`. **Keputusan user:** approksimasi
pakai breakpoint sudut B1 (91-135°→3, >136°→4), kehilangan pembeda
jongkok/tidak. Dicatat sebagai keterbatasan diketahui di komentar kode.

### Kelompok "menaik satu arah, hitungan" (0/1/2/3/≥4)
**H9 (baris 13), F1 (baris 16), F3 (baris 18)** — pola identik:
`0→0, 1→1, 2→2, 3→3, ≥4→4`

### Kelompok "lembah simetris kumulatif" (pusat 85-95, lebar +5/10/15/20)
**H5 (baris 9), H7 (baris 11)** — pola identik (ditulis sumber sebagai
rentang kumulatif inklusif "80-100", "75-105", dst — dikonversi ke band
eksklusif per level):
```
[85,95]→0
[80,85)∪(95,100]→1
[75,80)∪(100,105]→2
[70,75)∪(105,110]→3
(-∞,70)∪(110,∞)→4
```

### H2 (baris 6) — lembah, TIDAK simetris, ada anomali sumber
```
[85,95]→0
[80,85)∪(95.1,104.9]→1
[75,80)∪(100.1,105]→2   ⚠️ tumpang tindih dgn band di atas: 100.1-104.9
[70,75)∪(105.1,110]→3
(-∞,70)∪(110,∞)→4
```
⚠️ **Anomali terdokumentasi:** lebar band level-1 sisi atas (95.1-104.9,
~9.8cm) hampir dua kali lebar band level-2/3 (~5cm) dan tumpang tindih
dengan level-2 (100.1-104.9 diklaim oleh keduanya). Kemungkinan besar typo
sumber (mestinya ~99.9, bukan 104.9). **Keputusan user:** transkripsi apa
adanya, tidak ditebak. Aturan penyelesaian tumpang tindih: array band
dicek berurutan dari yang PALING RINGAN (poin 0) ke PALING BERAT (poin 4),
band pertama yang cocok menang — jadi nilai di 100.1-104.9 akan
terklasifikasi poin 1 (bukan 2), karena band level-1 dicek lebih dulu.

### H3 (baris 7) — lembah, bersih (tanpa tumpang tindih)
```
[95,105]→0
[85,95)∪(105,115]→1
[75,85)∪(115,125]→2
[65,75)∪(125,134.9]→3
(-∞,65)∪(134.9,∞)→4
```

### H8 (baris 12) — TIDAK diubah, tetap UNVERIFIED
Kalimat sumber: "lebih dari 10cm"(lvl0) → "lebih dari 20cm"(lvl1) →
"kurang dari 30cm"(lvl2) → "kurang dari 40cm"(lvl3) → "lebih dari
40.1cm"(lvl4). Arahnya tidak konsisten (naik lalu turun lalu naik lagi) —
bukan sekadar lebar band yang beda (seperti H2), tapi urutan yang secara
matematis tidak bisa membentuk partisi non-tumpang-tindih dari satu garis
bilangan (nyaris SELURUH rentang >20cm diklaim baik oleh level 0 maupun
level 1 sekaligus). Ini beda kategori dari anomali H2 yang "cuma" lebar
tidak konsisten — H8 butuh dokumen sumber yang lebih bersih untuk
ditranskripsi dengan benar. **Tetap `UNVERIFIED`, tidak diubah dari kode
saat ini**, didokumentasikan sebagai gap terbuka.

### E1 (baris 20), E2 (baris 21) — TIDAK diubah, tetap UNVERIFIED
Sumber hanya mendefinisikan kategori kualitatif biner (ada/tidak ada
gerakan), tidak ada skala bertingkat seperti parameter lain — sifatnya
memang berbeda (penilaian asesor, bukan pengukuran kontinu). **Keputusan
user:** dibiarkan seperti kode saat ini (manual input boolean/kategori,
`UNVERIFIED`), tidak dipaksakan skala 0-4.

## Perubahan Arsitektur: `Band` & `ThresholdTable`

```ts
export interface Band {
  min: number;   // inklusif; -Infinity untuk ujung bawah terbuka
  max: number;   // eksklusif; Infinity untuk ujung atas terbuka
  category: 'A' | 'A1' | 'A2';
  points: 0 | 1 | 2 | 3 | 4;
}

export interface ThresholdTable {
  provenance: Provenance;
  bands: Band[]; // urut menaik berdasar `min`; harus menutupi seluruh
                 // garis bilangan tanpa celah (boleh ada tumpang tindih
                 // terdokumentasi, diselesaikan lewat urutan array —
                 // band pertama yang cocok menang)
}
```

`scoreParam` berubah dari `bands.find((b) => value < b.max)` menjadi
`bands.find((b) => value >= b.min && value < b.max)`. Satu bentuk kode ini
menangani KEDUA bentuk (menaik satu arah maupun lembah) tanpa cabang
kondisional terpisah — band lembah cuma berarti ada beberapa `Band` dengan
`points` yang sama tapi `min`/`max` di dua sisi rentang optimal.

`assertBandsSorted` diperbarui: cek band terurut menaik berdasar `min`,
band pertama `min=-Infinity`, band terakhir `max=Infinity`, dan tidak ada
CELAH (`bands[i].max >= bands[i+1].min` — nilai di antara harus tetap
tercakup salah satu band). Tumpang tindih (seperti H2) diperbolehkan lolos
validasi ini secara sengaja, karena sudah diselesaikan lewat urutan array,
bukan dianggap error.

Empat *constructor helper* baru (menggantikan `hBands`/`bfBands` lama)
untuk pola yang berulang identik di atas: `ascendingDistanceBands`,
`ascendingAngleBands`, `ascendingCountBands`, `valleyBands` (dipakai utk
H5/H7 yang polanya identik). H2, H3, H8 (tetap unverified), E1/E2 (tetap
unverified) ditulis eksplisit tanpa helper karena masing-masing unik.

## Perubahan `scoring.ts`: Skala Poin 0-4 & RiskLevel Baru

```ts
export type RiskLevel = 'Optimal' | 'Light Risk' | 'Medium Risk' | 'High Risk' | 'Critical';
```

**`riskLevelForPoints` dipecah jadi dua fungsi** — memperbaiki bug lama
yang memakai cutoff sama untuk skala kecil (satu parameter) dan skala besar
(total 17 parameter):

```ts
// Untuk SATU parameter (0-4 poin) — dipakai di scoreParam.
export function riskLevelForParamPoints(points: 0|1|2|3|4): RiskLevel {
  const levels: RiskLevel[] = ['Optimal', 'Light Risk', 'Medium Risk', 'High Risk', 'Critical'];
  return levels[points];
}

// Untuk TOTAL keseluruhan asesmen — berbasis PERSENTASE dari skor
// maksimal (bukan angka absolut), supaya otomatis menyesuaikan berapa pun
// totalnya. Cutoff persentase adalah ASUMSI penulis spec (bukan dari
// dokumen sumber, karena sumber tidak mendefinisikan klasifikasi skor
// TOTAL) — perlu dikonfirmasi user saat review spec.
export function riskLevelForTotal(totalScore: number, maxScore: number): RiskLevel {
  const pct = maxScore > 0 ? totalScore / maxScore : 0;
  if (pct < 0.25) return 'Optimal';
  if (pct < 0.45) return 'Light Risk';
  if (pct < 0.65) return 'Medium Risk';
  if (pct < 0.85) return 'High Risk';
  return 'Critical';
}
```

`finalizeAssessment` (di `finalize.ts`) berubah dari
`riskLevelForPoints(totalScore)` menjadi
`riskLevelForTotal(totalScore, maxScore)`.

`scoreParam` berubah dari `riskLevelForPoints(band.points)` menjadi
`riskLevelForParamPoints(band.points)`.

⚠️ **Perlu konfirmasi user:** persentase cutoff di atas (25/45/65/85%)
adalah tebakan wajar penulis spec, BUKAN dari dokumen sumber — MME_S1-1
tidak mendefinisikan klasifikasi skor total sama sekali (cuma per
parameter). Kalau user punya angka pasti dari pengalaman/standar
perusahaan, sebutkan saat review spec ini.

## Status Validasi Per-Parameter (bukan lagi satu flag)

`isUnverified(code)` sudah ada di `thresholds.ts` — cukup dipakai di UI,
**tidak perlu field baru di `StoredAssessment`** (provenance adalah
properti statis tabel threshold, bukan sesuatu yang berbeda per sesi
asesmen).

Perubahan tampilan:
- **`app/results/page.tsx`**: tiap baris tabel parameter dapat ikon kecil
  (⚠) di sebelah kode kalau `isUnverified(p.code)` true, plus satu baris
  ringkasan di atas tabel ("15 dari 17 parameter tervalidasi terhadap
  standar MME"). Banner besar "Belum Tervalidasi" yang lama (berdasar
  `assessment.unverified`) **dihapus**, diganti ringkasan ini.
- **`lib/export/pdf.ts`**: tabel parameter dapat kolom/tanda tambahan
  untuk baris yang unverified, plus baris ringkasan yang sama.
- **`lib/export/csv.ts`**: kolom "Tervalidasi" per baris parameter
  (Ya/Tidak) menggantikan satu kolom "Belum Tervalidasi" di metadata.
- **`StoredAssessment.unverified` (schema field)**: **dihapus** dari tipe
  `StoredAssessment` (`lib/db/schema.ts`) dan dari objek yang dikirim ke
  `saveAssessment` di `hooks/usePoseAssessment.ts`'s `stop()`. Tidak ada
  data produksi nyata yang perlu dijaga kompatibel (app ini belum dipakai
  di luar sesi pengembangan ini) — mempertahankan field yang tidak dibaca
  siapa pun cuma menambah cruft. **Tidak perlu bump versi Dexie**: field
  ini bukan bagian dari string index `.stores()` (`'++id, operatorId,
  timestamp, riskLevel'` di `lib/db/repository.ts`), jadi menghapusnya
  dari interface TypeScript murni perubahan level-tipe, tidak menyentuh
  skema IndexedDB sama sekali.

## Dampak ke `maxPoints()` / Normalisasi Radar

`maxPointsForCode`/`maxPoints()` (sudah ada, murni derivasi dari
`THRESHOLDS`) otomatis menyesuaikan begitu bands berubah — tidak perlu
diubah manual. Nilai `maxPoints()` akan naik dari 43 menjadi
lebih tinggi (15 parameter kini maksimal 4 poin, bukan 3; E1/E2 tetap
seperti sebelumnya) — dihitung otomatis oleh reviewer task nanti, bukan
ditebak di spec ini.

## Global Constraints

- TypeScript strict mode.
- Tidak ada `Math.random()`.
- Perubahan ini murni logic (`lib/ergonomics/thresholds.ts`,
  `scoring.ts`, `finalize.ts`) + tampilan (`/results`, `pdf.ts`, `csv.ts`)
  — **di-TDD penuh** untuk bagian logic (unit test tiap kelompok band,
  termasuk kasus tumpang-tindih H2 dan batas H3), verifikasi manual untuk
  bagian tampilan.
- `docs/reference/mme-ergonomic-standard.xls` disalin ke repo sebagai
  bukti sumber (commit sekali, file biner, ~2.2MB — didokumentasikan
  kenapa disertakan, bukan dihapus/diabaikan git).
- Setiap band yang diinterpolasi/diasumsikan (H1 level-1, B2 level 3-4,
  cutoff persentase RiskLevel total) **wajib** punya komentar kode yang
  jelas membedakannya dari data literal sumber.
- Task yang menyentuh halaman (`/results`, export) tetap ikuti pola
  proyek: `npm run build` wajib, cek `tsconfig.json` bersih dari diff.

## File yang Terpengaruh

- `lib/ergonomics/thresholds.ts` — rewrite penuh (tipe `Band`/`Provenance`,
  15 tabel threshold baru, helper baru).
- `lib/ergonomics/scoring.ts` — `RiskLevel` +`Critical`, pecah
  `riskLevelForPoints` jadi `riskLevelForParamPoints`+`riskLevelForTotal`.
- `lib/ergonomics/finalize.ts` — pakai `riskLevelForTotal`.
- `app/results/page.tsx` — hapus banner unverified lama, tambah penanda
  per-baris + ringkasan.
- `lib/export/pdf.ts` — tanda per-baris + ringkasan validasi.
- `lib/export/csv.ts` — kolom "Tervalidasi" per baris.
- `docs/reference/mme-ergonomic-standard.xls` — file baru (disalin dari
  sumber user).
- Test yang sudah ada (`thresholds` implisit lewat `scoring.test.ts`,
  `radar-data.test.ts`, dll) — perlu direview/diperbarui karena
  `maxPoints()` berubah nilai.

## Yang TIDAK Berubah

- `H8`, `E1`, `E2` tetap `UNVERIFIED`, kode tidak disentuh.
- `FrameComputer` (`lib/ergonomics/compute.ts`) — tidak berubah, termasuk
  B2 (tetap hanya menghitung sudut badan, tidak menambah deteksi sudut
  lutut untuk jongkok).
- `StoredAssessment` schema — tidak ada field dihapus/ditambah.
- Halaman kamera (`/calibration`, `/zones`, `/assessment`,
  `hooks/usePoseAssessment.ts`) — tidak disentuh oleh rencana ini (di luar
  scope; bug overlay skeleton yang dilaporkan user sebelumnya ditangani
  terpisah).
