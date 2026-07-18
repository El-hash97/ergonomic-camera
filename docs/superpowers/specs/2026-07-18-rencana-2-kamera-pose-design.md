# Rencana 2: Kamera + Deteksi Pose + Setup Workspace

**Tanggal:** 2026-07-18
**Status:** Disetujui, menunggu rencana implementasi
**Melanjutkan dari:** [2026-07-17-ergonomi-camera-ai-nextjs-design.md](2026-07-17-ergonomi-camera-ai-nextjs-design.md) (spec induk, disetujui) dan Rencana 1 (Fondasi, selesai — lihat `docs/superpowers/plans/2026-07-17-rebuild-nextjs-1-fondasi.md`)

## Ringkasan

Rencana 1 membangun seluruh logika ergonomi sebagai fungsi murni tanpa kamera:
`lib/ergonomics/` (parameter, threshold, scoring, agregasi), `lib/workspace/`
(kalibrasi, zona, fase), `lib/db/` (Dexie). Semuanya teruji, tapi tidak ada
yang menyentuh kamera atau tampilan sungguhan.

Rencana 2 menyambungkan itu semua ke MoveNet dan membangun empat halaman yang
menyentuh kamera: setup, kalibrasi, penandaan zona, dan asesmen langsung.
Setelah rencana ini selesai, aplikasi bisa benar-benar dipakai untuk
mengambil satu asesmen dari awal sampai nilai 13 parameter `computed`
muncul — meskipun halaman hasil/riwayat/ekspor (Rencana 3) belum ada.

## Keputusan yang mendasari rencana ini

Tiga keputusan diambil lewat brainstorming sebelum rencana ini ditulis:

1. **Konfigurasi workspace tunggal.** Kalibrasi dan zona disimpan sekali per
   penempatan kamera dan dipakai ulang, bukan diulang tiap asesmen — sesuai
   pernyataan spec induk. Ini butuh tabel Dexie baru (`workspaceConfig`,
   profil tunggal) yang terpisah dari `assessments`: yang terakhir menyimpan
   *snapshot* kalibrasi+zona pada saat asesmen itu direkam (agar hasil lama
   tetap bisa ditafsirkan kalau layout berubah), sementara `workspaceConfig`
   menyimpan konfigurasi *aktif* yang dipakai sebagai default sesi berikutnya.
2. **Alur "langsung ke asesmen" dengan opsi kalibrasi ulang.** Kalau
   `workspaceConfig` sudah ada dari sesi sebelumnya, operator langsung ke
   `/assessment` setelah mengisi form setup — tidak dipaksa mengonfirmasi
   ulang kalibrasi/zona setiap kali. Tombol "Kalibrasi Ulang" tetap tersedia
   untuk kasus kamera dipindah.
3. **Hook kustom `usePoseAssessment`.** Kamera, loop deteksi, pemanggilan
   `compute.ts`, agregasi, dan penulisan ke Zustand store semuanya dibungkus
   satu hook. Halaman `/assessment` murni presentasional — membaca state dari
   store, tidak menjalankan logika sendiri. Ini mempertahankan disiplin
   "logika murni terpisah dari DOM" yang terbukti berhasil di Rencana 1:
   `compute.ts` tetap bisa diuji dengan Vitest tanpa kamera sungguhan.

## Komponen baru

```
lib/pose/
  detector.ts          — wrapper MoveNet (load model, estimatePoses)
  geometry.ts           — murni: keypoint → sudut & jarak
lib/ergonomics/
  compute.ts             — murni: pose + zona + fase + kalibrasi → nilai 13 parameter
lib/db/
  workspace-schema.ts    — skema `WorkspaceConfig` (kalibrasi+zona aktif, profil tunggal)
  workspace-repo.ts      — get/set/clear konfigurasi workspace aktif
hooks/
  usePoseAssessment.ts   — mesin asesmen: kamera + loop + compute + agregasi + store
store/
  assessment-store.ts    — Zustand: state sesi asesmen yang sedang berjalan
app/
  setup/page.tsx          — form data operator; cek workspaceConfig ada/tidak
  calibration/page.tsx     — klik 2 titik di frame beku + input panjang cm
  zones/page.tsx            — klik-tarik 3 kotak zona di frame beku
  assessment/page.tsx        — video + overlay + parameter live, pakai usePoseAssessment
```

`geometry.ts` tidak boleh tahu apa-apa soal ergonomi (sama seperti Rencana 1);
`compute.ts` yang menerjemahkan geometri + zona + fase + kalibrasi menjadi
nilai 13 parameter bernama (H1, H2, dst).

## Alur halaman

```
/setup (isi data operator: operatorId, operatorName, department, taskDesc)
  ├─ workspaceConfig ada? → langsung ke /assessment (tombol "Kalibrasi Ulang" tersedia)
  └─ belum ada?           → /calibration → /zones → /assessment
```

Saat asesmen dimulai, `workspaceConfig` aktif (kalibrasi + zona) disalin
sebagai snapshot ke field `calibration`/`zones` pada `StoredAssessment`
(skema ini sudah ada dari Rencana 1 Task 9 — tidak perlu migrasi skema
`assessments`, hanya tabel `workspaceConfig` yang baru).

## Interaksi

- **Kalibrasi** (`/calibration`): kamera aktif, tombol "Bekukan Frame".
  Setelah beku: klik titik pertama, klik titik kedua (garis penghubung
  tergambar), input panjang asli dalam cm di form kecil, tombol
  "Konfirmasi Kalibrasi" memanggil `calibrate()` dari
  `lib/workspace/calibration.ts` (Rencana 1) langsung — tidak ada rumus baru
  yang ditulis di sini.
- **Zona** (`/zones`): frame beku yang sama. Tiga tombol label
  (`part_bin`/`assembly`/`tool`) menentukan zona mana yang sedang digambar;
  klik-tarik menggambar kotaknya di atas gambar. Kotak yang sudah digambar
  bisa diulang sebelum "Konfirmasi Zona". `Zone`/`Rect` dari
  `lib/workspace/zones.ts` dipakai langsung, tanpa bentuk data baru.
- **Live assessment** (`/assessment`): video + canvas overlay skeleton
  (diskalakan benar ke ukuran tampilan, menghormati setting mirror —
  perbaikan temuan #7) di atasnya. Panel di samping menampilkan 13 nilai
  parameter `computed` yang ter-update tiap frame, plus 4 field `manual`
  (H3, H9, E1, E2) yang diisi penilai sebelum submit. Tombol Mulai/Jeda/Stop.
  **Menekan Stop memanggil `saveAssessment()`** (`lib/db/repository.ts`,
  Rencana 1) dengan hasil agregasi sesi + 4 nilai manual + snapshot
  kalibrasi/zona — asesmen benar-benar tersimpan ke `assessments`, bukan
  hilang begitu saja. Karena `/results/[id]` belum ada (Rencana 3), setelah
  tersimpan halaman menampilkan konfirmasi sederhana (skor total + tautan
  "lihat di riwayat nanti") alih-alih tampilan hasil lengkap dengan radar
  chart. Ini memastikan Rencana 2 menghasilkan aplikasi yang benar-benar
  bisa dipakai ambil-simpan satu asesmen utuh, bukan demo yang datanya
  menguap saat Stop ditekan.

## Penanganan error

Pesan spesifik per kondisi, bukan generik — ini alat pabrik yang perlu bisa
di-*troubleshoot* di lapangan tanpa developer hadir:

| Kondisi | Pesan | Aksi |
|---|---|---|
| Izin kamera ditolak | "Akses kamera ditolak. Aktifkan izin kamera di pengaturan browser." | Tombol "Coba Lagi" |
| Tak ada perangkat kamera | "Kamera tidak ditemukan. Pastikan kamera terhubung." | Tombol "Coba Lagi" |
| Model MoveNet gagal dimuat | "Gagal memuat model deteksi. Periksa koneksi internet (hanya diperlukan saat pertama kali)." | Tombol "Coba Lagi" |
| Loading model lambat (>5 detik) | Indikator progres tetap tampil, tidak dianggap error | — |

## Testing

Mengikuti disiplin Rencana 1: fungsi murni diuji dengan Vitest, kode yang
menyentuh browser diverifikasi manual.

- **Diuji dengan Vitest** (murni, tanpa kamera): `geometry.ts`, `compute.ts`
  (pose+zona+fase tiruan sebagai input), `workspace-repo.ts` (dengan
  `fake-indexeddb`, pola sama seperti `repository.ts` Rencana 1).
- **Tidak di-TDD, diverifikasi manual lewat Browser preview**: `detector.ts`,
  `usePoseAssessment.ts`, dan keempat halaman kamera. Ini bukan celah yang
  disembunyikan — kode yang butuh kamera sungguhan tidak bisa diuji jujur
  dengan mock tanpa kehilangan maknanya, jadi verifikasinya adalah menjalankan
  aplikasi sungguhan di browser dan mengonfirmasi perilakunya, bukan menulis
  unit test palsu yang hanya menyamarkan ketidakmampuan itu.

## Perbaikan bug yang termasuk di rencana ini

- **#7** — overlay skeleton diskalakan benar ke ukuran tampilan, menghormati
  mirror.
- **#8** — titik tengah H1 diturunkan dari lebar video sungguhan, bukan
  hardcode `320`.
- **#9** — setting resolusi & mirror (dari halaman settings, dibangun di
  Rencana 3) benar-benar dipakai oleh `detector.ts` dan overlay, bukan
  tersimpan di DOM tanpa efek.

## Guard `tsconfig.json`

Insiden `next build`/`next dev` menulis ulang `tsconfig.json` (`jsx: preserve`
→ `react-jsx`) telah terjadi dua kali di Rencana 1 — sekali ter-commit,
sekali di working tree. Rencana 2 menutup celah ini di task pertama:
skrip `predev`/`prebuild` (atau setara) yang menjalankan
`git diff --exit-code tsconfig.json` dan gagal dengan pesan jelas jika file
itu berubah, sebelum insiden ketiga terjadi.

## Ruang lingkup

### Termasuk

Wrapper MoveNet; `geometry.ts`; `compute.ts` (13 parameter `computed`); tabel
`workspaceConfig` + repository; hook `usePoseAssessment`; Zustand
`assessment-store`; empat halaman (`/setup`, `/calibration`, `/zones`,
`/assessment`); penanganan error kamera/model spesifik; perbaikan temuan #7,
#8, #9; guard `tsconfig.json`.

### Tidak termasuk (Rencana 3)

Halaman hasil (`/results/[id]`), riwayat (`/history`), pengaturan
(`/settings`), radar chart, ekspor PDF/CSV, filter riwayat, halaman detail
asesmen, empat field `manual` — form-nya dibangun di sini (bagian dari halaman
`/assessment`) tapi penyimpanan akhir & tampilan hasil tetap Rencana 3.

### Tidak termasuk (di luar seluruh proyek rebuild)

Sama seperti dinyatakan di spec induk: kalibrasi otomatis berbasis marker,
koreksi perspektif, MediaPipe Hands/FaceMesh, deteksi fase menarik/mendorong,
backend/login/sinkronisasi, perbandingan antar-asesmen.

## Risiko

| Risiko | Mitigasi |
|---|---|
| `workspaceConfig` desync dari kamera fisik (kamera digeser tanpa kalibrasi ulang) | Tombol "Kalibrasi Ulang" selalu terlihat; snapshot per-asesmen tetap akurat untuk histori meski konfigurasi aktif berubah setelahnya |
| MoveNet lambat/gagal dimuat di jaringan pabrik yang lambat | Pesan spesifik + retry. **Koreksi pasca-implementasi:** npm (Rencana 1) hanya membundel *kode* `@tensorflow-models/pose-detection`, BUKAN bobot modelnya — `loadDetector()` (`lib/pose/detector.ts`) tetap mengambil bobot MoveNet dari CDN Google (`storage.googleapis.com`) saat pertama kali dipakai. Klaim awal "tidak perlu CDN" keliru; ditemukan saat review akhir Rencana 2. Jika pemakaian benar-benar offline di pabrik diperlukan, perlu `modelUrl` yang self-hosted — belum dikerjakan, dicatat sebagai risiko terbuka. |
| Kode kamera tidak bisa di-TDD → bug lolos ke produksi | Verifikasi manual wajib lewat Browser preview sebagai bagian dari setiap task yang menyentuh `detector.ts`/`usePoseAssessment`/halaman kamera, bukan opsional |
| `tsconfig.json` ter-tulis-ulang lagi (sudah 2×) | Guard `predev`/`prebuild` di task pertama rencana ini |

## Kriteria selesai

1. `npm run dev` menampilkan feed kamera sungguhan dengan overlay skeleton
   yang sejajar tepat (termasuk saat mirror aktif).
2. Kalibrasi dua titik menghasilkan `WorkspaceConfig` tersimpan, dipakai
   ulang di sesi berikutnya tanpa diulang.
3. Zona tergambar, tersimpan ke `WorkspaceConfig`, dan snapshot-nya ikut ke
   `StoredAssessment` saat asesmen dimulai.
4. 13 parameter `computed` menampilkan nilai live yang berubah mengikuti
   pose sungguhan (bukan konstanta, bukan `Math.random()`).
5. 4 parameter `manual` (H3, H9, E1, E2) punya field input di halaman
   asesmen.
6. Error kamera/model menampilkan pesan spesifik per kondisi, bukan
   `alert()` generik.
7. `geometry.ts`, `compute.ts`, `workspace-repo.ts` punya unit test Vitest
   yang lolos.
8. `git diff --exit-code tsconfig.json` terpasang sebagai guard sebelum
   `dev`/`build`.
9. Alur "langsung ke asesmen" berfungsi ketika `workspaceConfig` sudah ada;
   alur "kalibrasi → zona → asesmen" berfungsi ketika belum ada.
10. Menekan Stop di `/assessment` benar-benar memanggil `saveAssessment()`
    dan record-nya muncul di tabel `assessments` (Dexie) — bisa diverifikasi
    lewat DevTools meski belum ada halaman riwayat untuk melihatnya.
