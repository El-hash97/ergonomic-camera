# Rencana 4: Threshold Ergonomi Asli dari Dokumen MME — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ganti threshold 15 dari 17 parameter ergonomi dengan data asli dari dokumen standar MME (`docs/reference/mme-ergonomic-standard.xls`), perbaiki arsitektur `Band` agar mendukung parameter berbentuk "lembah", naikkan skala poin ke 0-4, perbaiki bug klasifikasi risiko total, dan ubah status validasi jadi per-parameter.

**Architecture:** `Band` diubah dari `{max, category, points}` jadi `{min, max, category, points}` — satu bentuk kode (`value >= min && value < max`) menangani baik parameter menaik-satu-arah maupun lembah (dua sisi). `riskLevelForPoints` dipecah jadi `riskLevelForParamPoints` (skala kecil, per parameter) dan `riskLevelForTotal` (skala besar, persentase dari skor maksimal). Status validasi dibaca langsung dari `isUnverified(code)` yang sudah ada (properti statis tabel threshold), bukan field baru di database.

**Tech Stack:** TypeScript, Vitest (unit test), Next.js App Router (halaman), jsPDF/jspdf-autotable (PDF), Dexie (IndexedDB — tidak ada perubahan skema).

## Global Constraints

- TypeScript strict mode di seluruh proyek.
- Tidak ada `Math.random()` di mana pun.
- Logic murni (`lib/ergonomics/*`, `lib/export/csv.ts`) wajib TDD dengan test lengkap sebelum implementasi.
- Halaman/kode kamera (`app/results/page.tsx`, `app/history/page.tsx`, `hooks/usePoseAssessment.ts`) wajib diverifikasi lewat `npm run build` (bukan cuma `npm run dev`), karena proyek ini pakai `output: 'export'` (static export) — kesalahan tertentu (mis. Suspense boundary) hanya muncul saat build.
- `lib/export/pdf.ts` TIDAK di-unit-test (konvensi proyek: kode yang menyentuh jsPDF/Blob diverifikasi manual, bukan lewat Vitest) — cukup `npx tsc --noEmit`.
- Setiap task WAJIB cek `git diff tsconfig.json` kosong sebelum commit — `next build`/`next dev` di proyek ini punya bug dikenal yang menulis ulang `tsconfig.json` (`jsx` jadi `react-jsx`, menambah entri `.next/dev/types/**/*.ts` ke `include`). Kalau kotor: `git checkout -- tsconfig.json` sebelum commit.
- Commit kecil dan sering, satu per task (atau per sub-langkah TDD kalau task besar).

---

### Task 1: `lib/ergonomics/thresholds.ts` — arsitektur baru + 15 threshold asli

**Files:**
- Modify: `lib/ergonomics/thresholds.ts` (rewrite penuh)
- Modify: `lib/ergonomics/thresholds.test.ts` (rewrite penuh)

**Interfaces:**
- Consumes: `ParamCode` dari `./parameters`.
- Produces: `Band { min: number; max: number; category: 'A'|'A1'|'A2'; points: 0|1|2|3|4 }`, `ThresholdTable { provenance: Provenance; bands: Band[] }`, `Provenance = 'UNVERIFIED' | { doc: string; sheet: string; row: number }`, `THRESHOLDS: Record<ParamCode, ThresholdTable>`, `assertBandsSorted(code, table): void`, `validateAllThresholds(): void`, `isUnverified(code): boolean` — semua nama fungsi/tipe ini SAMA dengan sebelumnya (konsumen di `scoring.ts` dkk tidak perlu tahu field `min` baru ada, kecuali kode yang membangun `Band` literal langsung seperti test).

- [ ] **Step 1: Tulis test yang gagal**

Ganti seluruh isi `lib/ergonomics/thresholds.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import {
  THRESHOLDS, assertBandsSorted, validateAllThresholds, isUnverified,
} from './thresholds';
import { PARAM_CODES } from './parameters';

describe('thresholds', () => {
  it('punya tabel untuk setiap parameter', () => {
    for (const code of PARAM_CODES) {
      expect(THRESHOLDS[code]).toBeDefined();
      expect(THRESHOLDS[code].bands.length).toBeGreaterThan(0);
    }
  });

  it('semua bands menutupi seluruh garis bilangan tanpa celah', () => {
    expect(() => validateAllThresholds()).not.toThrow();
  });

  it('assertBandsSorted melempar untuk bands yang ada celah', () => {
    const bad = { provenance: 'UNVERIFIED' as const, bands: [
      { min: -Infinity, max: 50, category: 'A' as const, points: 0 as const },
      { min: 60, max: Infinity, category: 'A1' as const, points: 1 as const },
    ]};
    expect(() => assertBandsSorted('H2', bad)).toThrow(/celah/i);
  });

  it('assertBandsSorted TIDAK melempar untuk tumpang tindih terdokumentasi', () => {
    const overlapping = { provenance: 'UNVERIFIED' as const, bands: [
      { min: -Infinity, max: 50, category: 'A' as const, points: 0 as const },
      { min: 40, max: Infinity, category: 'A1' as const, points: 1 as const },
    ]};
    expect(() => assertBandsSorted('H2', overlapping)).not.toThrow();
  });

  it('H8, E1, E2 tetap UNVERIFIED (sumber tidak cukup untuk ditranskripsi)', () => {
    expect(isUnverified('H8')).toBe(true);
    expect(isUnverified('E1')).toBe(true);
    expect(isUnverified('E2')).toBe(true);
  });

  it('14 parameter lain kini tervalidasi terhadap dokumen MME', () => {
    const verified = PARAM_CODES.filter((c) => !isUnverified(c)).sort();
    expect(verified).toEqual(
      ['B1', 'B2', 'F1', 'F2', 'F3', 'F4', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7', 'H9'].sort(),
    );
  });

  it('band terakhir menampung nilai tak terhingga', () => {
    for (const code of PARAM_CODES) {
      const last = THRESHOLDS[code].bands.at(-1)!;
      expect(last.max).toBe(Infinity);
    }
  });

  it('H1 (interpolasi band kosong dari pola H4/H6): 55cm masuk band poin 1', () => {
    const band = THRESHOLDS.H1.bands.find((b) => 55 >= b.min && 55 < b.max);
    expect(band?.points).toBe(1);
  });

  it('H2 lembah: nilai jauh di bawah maupun jauh di atas optimal sama-sama 4 poin', () => {
    expect(THRESHOLDS.H2.bands.find((b) => 50 >= b.min && 50 < b.max)?.points).toBe(4);
    expect(THRESHOLDS.H2.bands.find((b) => 150 >= b.min && 150 < b.max)?.points).toBe(4);
  });

  it('H2: tumpang tindih terdokumentasi diselesaikan lewat urutan array (band paling ringan menang)', () => {
    // 102 ada di band poin=1 (95.1-104.9) DAN band poin=2 (100.1-105.1)
    // sekaligus -- band poin=1 dicek lebih dulu di array, jadi menang.
    const band = THRESHOLDS.H2.bands.find((b) => 102 >= b.min && 102 < b.max);
    expect(band?.points).toBe(1);
  });

  it('H3 lembah: batas presisi (134.9) tidak menyisakan celah', () => {
    expect(THRESHOLDS.H3.bands.find((b) => 134.9 >= b.min && 134.9 < b.max)?.points).toBe(4);
    expect(THRESHOLDS.H3.bands.find((b) => 134.8 >= b.min && 134.8 < b.max)?.points).toBe(3);
  });

  it('provenance parameter tervalidasi mengutip dokumen MME', () => {
    const p = THRESHOLDS.H4.provenance;
    expect(p).not.toBe('UNVERIFIED');
    if (p !== 'UNVERIFIED') {
      expect(p.doc).toBe('docs/reference/mme-ergonomic-standard.xls');
      expect(p.sheet).toBe('MME_S1-1');
    }
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npx vitest run lib/ergonomics/thresholds.test.ts`
Expected: FAIL — `THRESHOLDS.H2.bands.find(...)` dkk tidak ada field `min` di tipe `Band` lama, atau nilai belum sesuai.

- [ ] **Step 3: Implementasi**

Ganti seluruh isi `lib/ergonomics/thresholds.ts`:

```ts
import type { ParamCode } from './parameters';

export type Provenance = 'UNVERIFIED' | { doc: string; sheet: string; row: number };

export interface Band {
  min: number;
  max: number;
  category: 'A' | 'A1' | 'A2';
  points: 0 | 1 | 2 | 3 | 4;
}

export interface ThresholdTable {
  provenance: Provenance;
  bands: Band[];
}

/**
 * CATATAN PROVENANCE: 14 dari 17 parameter (semua kecuali H8, E1, E2)
 * memakai threshold asli dari dokumen standar MME (docs/reference/
 * mme-ergonomic-standard.xls, sheet MME_S1-1) -- lihat spec
 * docs/superpowers/specs/2026-07-18-rencana-4-threshold-mme-design.md
 * untuk transkripsi lengkap & keputusan tiap parameter.
 *
 * H8: sumber MME_S1-1 baris 12 tidak konsisten arah (naik-turun-naik),
 * tidak bisa ditranskripsi jadi band non-tumpang-tindih yang koheren --
 * tetap UNVERIFIED, nilai lama dipertahankan (cuma dimigrasikan ke
 * bentuk min/max baru).
 * E1, E2: sumber cuma mendefinisikan kategori kualitatif biner, tidak ada
 * skala bertingkat -- tetap UNVERIFIED, tidak diubah.
 */
const U: Provenance = 'UNVERIFIED';
const MME_DOC = 'docs/reference/mme-ergonomic-standard.xls';
function mme(row: number): Provenance {
  return { doc: MME_DOC, sheet: 'MME_S1-1', row };
}

/**
 * Band menaik satu arah (nilai makin besar = makin buruk). Dipakai utk
 * parameter jarak (cm), sudut (derajat), dan hitungan -- semuanya
 * berbentuk sama di sumber: 4 breakpoint membagi 5 level (poin 0-4).
 * Kategori selalu 'A' di semua level (sumber MME_S1-1 tidak membedakan
 * A1/A2 untuk parameter satu-arah, beda dari parameter lembah).
 */
function ascendingBands(b0: number, b1: number, b2: number, b3: number): Band[] {
  return [
    { min: -Infinity, max: b0, category: 'A', points: 0 },
    { min: b0, max: b1, category: 'A', points: 1 },
    { min: b1, max: b2, category: 'A', points: 2 },
    { min: b2, max: b3, category: 'A', points: 3 },
    { min: b3, max: Infinity, category: 'A', points: 4 },
  ];
}

/**
 * Band "lembah" simetris: rentang optimal [lo,hi], melebar w1/w2/w3 di
 * KEDUA sisi (nilai terlalu rendah ATAU terlalu tinggi sama-sama buruk).
 * Dipakai utk H5/H7 yang polanya identik & bersih (sumber MME_S1-1 tidak
 * ada presisi desimal tambahan di titik transisi, beda dari H2/H3 di
 * bawah yang butuh presisi literal demi konsistensi tanpa celah).
 */
function valleyBands(lo: number, hi: number, w1: number, w2: number, w3: number): Band[] {
  return [
    { min: -Infinity, max: lo - w3, category: 'A1', points: 4 },
    { min: lo - w3, max: lo - w2, category: 'A1', points: 3 },
    { min: lo - w2, max: lo - w1, category: 'A1', points: 2 },
    { min: lo - w1, max: lo, category: 'A1', points: 1 },
    { min: lo, max: hi, category: 'A', points: 0 },
    { min: hi, max: hi + w1, category: 'A2', points: 1 },
    { min: hi + w1, max: hi + w2, category: 'A2', points: 2 },
    { min: hi + w2, max: hi + w3, category: 'A2', points: 3 },
    { min: hi + w3, max: Infinity, category: 'A2', points: 4 },
  ];
}

export const THRESHOLDS: Record<ParamCode, ThresholdTable> = {
  // H1: sumber baris 5. Band poin-1 (50-60cm) KOSONG di sumber (sel
  // cuma berisi spasi) -- diinterpolasi dari pola identik H4/H6, BUKAN
  // data literal baris 5 untuk level ini secara spesifik.
  H1: { provenance: mme(5), bands: ascendingBands(50, 60, 70, 80) },

  // H2: sumber baris 6, bentuk lembah TIDAK simetris dengan anomali
  // terdokumentasi -- band poin=1 sisi atas (95.1-104.9) tumpang tindih
  // dengan band poin=2 sisi atas (100.1-105.1cm; batas atas diperluas
  // dari literal "105" ke "105.1" supaya menyambung tanpa celah ke band
  // poin=3 yang mulai persis di 105.1 -- lihat spec). Diselesaikan lewat
  // urutan array: band poin=1 dicek sebelum poin=2, jadi menang di zona
  // tumpang tindih (100.1-104.9).
  H2: {
    provenance: mme(6),
    bands: [
      { min: 85, max: 95.1, category: 'A', points: 0 },
      { min: 80, max: 85, category: 'A1', points: 1 },
      { min: 95.1, max: 104.9, category: 'A2', points: 1 },
      { min: 75, max: 80, category: 'A1', points: 2 },
      { min: 100.1, max: 105.1, category: 'A2', points: 2 },
      { min: 70, max: 75, category: 'A1', points: 3 },
      { min: 105.1, max: 110, category: 'A2', points: 3 },
      { min: -Infinity, max: 70, category: 'A1', points: 4 },
      { min: 110, max: Infinity, category: 'A2', points: 4 },
    ],
  },

  // H3: sumber baris 7, bentuk lembah BERSIH (tanpa tumpang tindih).
  // Batas sisi atas diperluas ke angka ".1" literal berikutnya
  // (105->105.1, 115->115.1, 125->125.1) supaya menyambung tanpa celah
  // ke band di atasnya -- sumber menulis presisi ini di SETIAP transisi
  // (beda dari H5/H7 yang cuma presisi di transisi terluar).
  H3: {
    provenance: mme(7),
    bands: [
      { min: -Infinity, max: 65, category: 'A1', points: 4 },
      { min: 65, max: 75, category: 'A1', points: 3 },
      { min: 75, max: 85, category: 'A1', points: 2 },
      { min: 85, max: 95, category: 'A1', points: 1 },
      { min: 95, max: 105.1, category: 'A', points: 0 },
      { min: 105.1, max: 115.1, category: 'A2', points: 1 },
      { min: 115.1, max: 125.1, category: 'A2', points: 2 },
      { min: 125.1, max: 134.9, category: 'A2', points: 3 },
      { min: 134.9, max: Infinity, category: 'A2', points: 4 },
    ],
  },

  // H4: sumber baris 8, lengkap tanpa sel kosong.
  H4: { provenance: mme(8), bands: ascendingBands(50, 60, 70, 80) },

  // H5: sumber baris 9, lembah simetris bersih.
  H5: { provenance: mme(9), bands: valleyBands(85, 95, 5, 10, 15) },

  // H6: sumber baris 10, sama persis dengan H1/H4 (tanpa sel kosong).
  H6: { provenance: mme(10), bands: ascendingBands(50, 60, 70, 80) },

  // H7: sumber baris 11, identik dengan H5.
  H7: { provenance: mme(11), bands: valleyBands(85, 95, 5, 10, 15) },

  // H8: TIDAK diubah -- sumber baris 12 tidak konsisten arah, tidak bisa
  // ditranskripsi jadi band koheren. Nilai & struktur lama dipertahankan
  // (dimigrasikan ke bentuk min/max baru, skala tetap 0-3 bukan 0-4).
  H8: {
    provenance: U,
    bands: [
      { min: -Infinity, max: 10, category: 'A', points: 0 },
      { min: 10, max: 20, category: 'A1', points: 1 },
      { min: 20, max: 30, category: 'A2', points: 2 },
      { min: 30, max: Infinity, category: 'A2', points: 3 },
    ],
  },

  // H9: sumber baris 13, hitungan pergantian pegangan tool.
  H9: { provenance: mme(13), bands: ascendingBands(1, 2, 3, 4) },

  // B1: sumber baris 14, rotasi badan.
  B1: { provenance: mme(14), bands: ascendingBands(5, 45, 90, 135) },

  // B2: sumber baris 15. 3 level pertama dari sumber (0-5,6-45,46-90
  // derajat), 2 level terakhir APPROKSIMASI -- sumber aslinya deskripsi
  // kualitatif "membungkuk+sedikit jongkok"/"membungkuk+jongkok" (butuh
  // deteksi sudut lutut yang belum ada di FrameComputer), diperkirakan
  // pakai breakpoint sudut yang sama dengan B1. Kehilangan pembeda
  // jongkok/tidak -- keterbatasan diketahui, lihat spec.
  B2: { provenance: mme(15), bands: ascendingBands(5, 45, 90, 135) },

  // F1: sumber baris 16, langkah mengambil part.
  F1: { provenance: mme(16), bands: ascendingBands(1, 2, 3, 4) },

  // F2: sumber baris 17, arah (rotasi) mengambil part.
  F2: { provenance: mme(17), bands: ascendingBands(5, 45, 90, 135) },

  // F3: sumber baris 18, langkah mengambil tool.
  F3: { provenance: mme(18), bands: ascendingBands(1, 2, 3, 4) },

  // F4: sumber baris 19, arah (rotasi) mengambil tool.
  F4: { provenance: mme(19), bands: ascendingBands(5, 45, 90, 135) },

  // E1: TIDAK diubah -- sumber baris 20 cuma kategori biner kualitatif,
  // tidak ada skala bertingkat. Struktur lama dipertahankan (migrasi
  // bentuk min/max, skala tetap 0-2).
  E1: {
    provenance: U,
    bands: [
      { min: -Infinity, max: 0, category: 'A', points: 0 },
      { min: 0, max: 1, category: 'A', points: 1 },
      { min: 1, max: Infinity, category: 'A', points: 2 },
    ],
  },

  // E2: TIDAK diubah -- sama alasan dengan E1 (sumber baris 21).
  E2: {
    provenance: U,
    bands: [
      { min: -Infinity, max: 0, category: 'A', points: 0 },
      { min: 0, max: 1, category: 'A', points: 1 },
      { min: 1, max: Infinity, category: 'A', points: 2 },
    ],
  },
};

/**
 * Memvalidasi satu tabel threshold: band harus menutupi seluruh garis
 * bilangan tanpa celah (setiap nilai riil harus cocok minimal satu
 * band). Tumpang tindih DIPERBOLEHKAN dengan sengaja (diselesaikan lewat
 * urutan array di scoreParam -- band pertama yang cocok menang) --
 * makanya validasi ini mengurutkan SALINAN bands berdasar `min` hanya
 * untuk mengecek celah, bukan menuntut array asli tersimpan berurutan
 * (array asli harus tetap berurutan "paling ringan ke paling berat"
 * supaya resolusi tumpang tindih benar).
 */
export function assertBandsSorted(code: ParamCode, table: ThresholdTable): void {
  const sorted = [...table.bands].sort((a, b) => a.min - b.min);
  if (sorted[0].min !== -Infinity) {
    throw new Error(
      `Threshold ${code}: band pertama (setelah diurutkan) harus min=-Infinity, dapat ${sorted[0].min}`,
    );
  }
  if (sorted[sorted.length - 1].max !== Infinity) {
    throw new Error(
      `Threshold ${code}: band terakhir (setelah diurutkan) harus max=Infinity, dapat ${sorted[sorted.length - 1].max}`,
    );
  }
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].min > sorted[i - 1].max) {
      throw new Error(
        `Threshold ${code}: ada celah -- band berakhir di max=${sorted[i - 1].max} ` +
          `tapi band berikutnya baru mulai di min=${sorted[i].min}. ` +
          `Setiap nilai harus tercakup minimal satu band (tumpang tindih boleh, celah tidak).`,
      );
    }
  }
}

export function validateAllThresholds(): void {
  for (const code of Object.keys(THRESHOLDS) as ParamCode[]) {
    assertBandsSorted(code, THRESHOLDS[code]);
  }
}

export function isUnverified(code: ParamCode): boolean {
  return THRESHOLDS[code].provenance === 'UNVERIFIED';
}
```

- [ ] **Step 4: Jalankan test, pastikan lolos**

Run: `npx vitest run lib/ergonomics/thresholds.test.ts`
Expected: semua test PASS.

- [ ] **Step 5: Verifikasi type-check**

Run: `npx tsc --noEmit`
Expected: ada error di `lib/ergonomics/scoring.ts` (karena masih pakai `Band`/`riskLevelForPoints` versi lama) — ini WAJAR di titik ini, akan hilang setelah Task 2. Pastikan TIDAK ada error di `lib/ergonomics/thresholds.ts` atau `thresholds.test.ts` sendiri.

- [ ] **Step 6: Verifikasi tsconfig.json, lalu commit**

```bash
git status && git diff tsconfig.json
git add lib/ergonomics/thresholds.ts lib/ergonomics/thresholds.test.ts
git commit -m "feat: threshold asli MME untuk 14 parameter + arsitektur band lembah"
```

---

### Task 2: `lib/ergonomics/scoring.ts` — skala poin 0-4 + perbaikan riskLevel

**Files:**
- Modify: `lib/ergonomics/scoring.ts` (rewrite penuh)
- Modify: `lib/ergonomics/scoring.test.ts` (rewrite penuh)
- Modify: `lib/ergonomics/radar-data.test.ts` (perbarui 2 nilai poin, tanpa ubah `radar-data.ts` sendiri)

**Interfaces:**
- Consumes: `THRESHOLDS`, `Band` dari `./thresholds` (Task 1).
- Produces: `RiskLevel` (5 nilai, +`'Critical'`), `ParamScore`, `riskLevelForParamPoints(points): RiskLevel`, `riskLevelForTotal(totalScore, maxScore): RiskLevel` (dua fungsi BARU menggantikan `riskLevelForPoints` lama — dipakai oleh `finalize.ts` di Task 3), `scoreParam`, `maxPointsForCode`, `maxPoints` (nama tidak berubah).

- [ ] **Step 1: Tulis test yang gagal**

Ganti seluruh isi `lib/ergonomics/scoring.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import {
  scoreParam, maxPoints, maxPointsForCode, riskLevelForParamPoints, riskLevelForTotal,
} from './scoring';
import { PARAM_CODES } from './parameters';

describe('scoreParam', () => {
  it('memberi 0 poin untuk nilai di rentang optimal', () => {
    // H4 ascendingBands(50,60,70,80): value 40 < 50 -> poin 0
    const s = scoreParam('H4', 40);
    expect(s.points).toBe(0);
    expect(s.risk).toBe('Optimal');
  });

  it('memilih band tengah dengan benar', () => {
    // H4: value 65 -> band ke-3 (60-70) -> poin 2
    expect(scoreParam('H4', 65).points).toBe(2);
  });

  it('memberi poin maksimum untuk nilai melebihi semua band', () => {
    expect(scoreParam('H4', 999).points).toBe(4);
  });

  it('nilai tepat di batas masuk band berikutnya (min inklusif)', () => {
    // band pakai value >= min; value == 50 masuk band poin 1 (bukan 0)
    expect(scoreParam('H4', 50).points).toBe(1);
  });

  it('parameter lembah (H2): nilai jauh di bawah ATAU jauh di atas optimal sama buruknya', () => {
    expect(scoreParam('H2', 50).points).toBe(4);
    expect(scoreParam('H2', 150).points).toBe(4);
    expect(scoreParam('H2', 90).points).toBe(0);
  });
});

describe('maxPoints', () => {
  it('menjumlahkan poin tertinggi tiap parameter dari tabel', () => {
    // 14 param skala 0-4 (max 4) + H8 skala 0-3 (max 3) + E1,E2 skala 0-2
    // (max 2 masing2) = 14*4 + 3 + 2*2 = 56 + 3 + 4 = 63
    expect(maxPoints()).toBe(63);
  });
});

describe('riskLevelForParamPoints', () => {
  it('memetakan poin satu parameter (0-4) ke 5 level risiko', () => {
    expect(riskLevelForParamPoints(0)).toBe('Optimal');
    expect(riskLevelForParamPoints(1)).toBe('Light Risk');
    expect(riskLevelForParamPoints(2)).toBe('Medium Risk');
    expect(riskLevelForParamPoints(3)).toBe('High Risk');
    expect(riskLevelForParamPoints(4)).toBe('Critical');
  });
});

describe('riskLevelForTotal', () => {
  it('memetakan persentase skor total ke 5 level risiko', () => {
    expect(riskLevelForTotal(0, 63)).toBe('Optimal');
    expect(riskLevelForTotal(15, 63)).toBe('Optimal'); // ~23.8%
    expect(riskLevelForTotal(16, 63)).toBe('Light Risk'); // ~25.4%
    expect(riskLevelForTotal(29, 63)).toBe('Medium Risk'); // ~46.0%
    expect(riskLevelForTotal(45, 63)).toBe('High Risk'); // ~71.4%
    expect(riskLevelForTotal(60, 63)).toBe('Critical'); // ~95.2%
  });

  it('mengembalikan Optimal kalau maxScore 0 (hindari pembagian oleh nol)', () => {
    expect(riskLevelForTotal(0, 0)).toBe('Optimal');
  });
});

describe('maxPointsForCode', () => {
  it('mengembalikan poin band tertinggi untuk satu kode', () => {
    expect(maxPointsForCode('H4')).toBe(4);
    expect(maxPointsForCode('H8')).toBe(3);
    expect(maxPointsForCode('E1')).toBe(2);
  });

  it('maxPoints() adalah jumlah maxPointsForCode semua kode', () => {
    const sum = PARAM_CODES.reduce((s, c) => s + maxPointsForCode(c), 0);
    expect(maxPoints()).toBe(sum);
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npx vitest run lib/ergonomics/scoring.test.ts`
Expected: FAIL — `riskLevelForParamPoints`/`riskLevelForTotal` belum ada (masih `riskLevelForPoints` lama).

- [ ] **Step 3: Implementasi**

Ganti seluruh isi `lib/ergonomics/scoring.ts`:

```ts
import type { ParamCode } from './parameters';
import { PARAM_CODES } from './parameters';
import { THRESHOLDS, type Band } from './thresholds';

export type RiskLevel = 'Optimal' | 'Light Risk' | 'Medium Risk' | 'High Risk' | 'Critical';

export interface ParamScore {
  code: ParamCode;
  value: number;
  category: Band['category'];
  risk: RiskLevel;
  points: number;
}

const PARAM_RISK_LEVELS: RiskLevel[] = ['Optimal', 'Light Risk', 'Medium Risk', 'High Risk', 'Critical'];

/** Level risiko untuk SATU parameter (poin 0-4) -- dipakai di scoreParam. */
export function riskLevelForParamPoints(points: 0 | 1 | 2 | 3 | 4): RiskLevel {
  return PARAM_RISK_LEVELS[points];
}

/**
 * Level risiko untuk TOTAL keseluruhan asesmen (jumlah 17 parameter),
 * berbasis PERSENTASE dari skor maksimal -- bukan angka poin absolut.
 * Memperbaiki bug lama: riskLevelForPoints() dulu dipakai untuk skala
 * kecil (satu parameter, 0-4) DAN skala besar (total, bisa puluhan)
 * dengan cutoff yang sama, membuat status keseluruhan nyaris selalu
 * "High Risk". Cutoff persentase (25/45/65/85%) adalah keputusan
 * penulis spec, dikonfirmasi user -- dokumen MME tidak mendefinisikan
 * klasifikasi skor total.
 */
export function riskLevelForTotal(totalScore: number, maxScore: number): RiskLevel {
  const pct = maxScore > 0 ? totalScore / maxScore : 0;
  if (pct < 0.25) return 'Optimal';
  if (pct < 0.45) return 'Light Risk';
  if (pct < 0.65) return 'Medium Risk';
  if (pct < 0.85) return 'High Risk';
  return 'Critical';
}

export function scoreParam(code: ParamCode, value: number): ParamScore {
  const { bands } = THRESHOLDS[code];
  const band = bands.find((b) => value >= b.min && value < b.max) ?? bands[bands.length - 1];
  return { code, value, category: band.category, risk: riskLevelForParamPoints(band.points), points: band.points };
}

export function maxPointsForCode(code: ParamCode): number {
  const bands = THRESHOLDS[code].bands;
  return Math.max(...bands.map((b) => b.points));
}

export function maxPoints(): number {
  return PARAM_CODES.reduce((sum, code) => sum + maxPointsForCode(code), 0);
}
```

- [ ] **Step 4: Perbarui `radar-data.test.ts`**

Ganti seluruh isi `lib/ergonomics/radar-data.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { toRadarPoints } from './radar-data';
import type { ParamScore } from './scoring';

function score(code: ParamScore['code'], points: number): ParamScore {
  return { code, value: 0, category: 'A', risk: 'Optimal', points };
}

describe('toRadarPoints', () => {
  it('poin 0 menghasilkan persentase 100', () => {
    expect(toRadarPoints([score('H1', 0)])[0].percent).toBe(100);
  });

  it('poin maksimum menghasilkan persentase 0', () => {
    // H1 kini skala 0-4 (bukan 0-3 seperti sebelum Rencana 4)
    expect(toRadarPoints([score('H1', 4)])[0].percent).toBe(0);
  });

  it('menormalisasi per-kode, bukan skala seragam', () => {
    // H8 tetap skala 0-3 (UNVERIFIED, tidak diperbarui Rencana 4),
    // H1 kini skala 0-4 -- dua kode dengan max berbeda membuktikan
    // normalisasi memang per-kode.
    const [h8, h1] = toRadarPoints([score('H8', 1), score('H1', 1)]);
    expect(h8.percent).toBeCloseTo(66.67, 1);
    expect(h1.percent).toBeCloseTo(75, 1);
  });
});
```

(File `lib/ergonomics/radar-data.ts` sendiri TIDAK diubah — sudah generik lewat `maxPointsForCode`.)

- [ ] **Step 5: Jalankan semua test yang tersentuh, pastikan lolos**

Run: `npx vitest run lib/ergonomics/scoring.test.ts lib/ergonomics/radar-data.test.ts`
Expected: semua PASS.

- [ ] **Step 6: Verifikasi type-check**

Run: `npx tsc --noEmit`
Expected: ada error di `lib/ergonomics/finalize.ts` (masih pakai `riskLevelForPoints` lama) — WAJAR, hilang setelah Task 3.

- [ ] **Step 7: Verifikasi tsconfig.json, lalu commit**

```bash
git status && git diff tsconfig.json
git add lib/ergonomics/scoring.ts lib/ergonomics/scoring.test.ts lib/ergonomics/radar-data.test.ts
git commit -m "feat: skala poin 0-4 + pecah riskLevelForPoints jadi param/total (fix bug klasifikasi risiko total)"
```

---

### Task 3: `lib/ergonomics/finalize.ts` — pakai `riskLevelForTotal`

**Files:**
- Modify: `lib/ergonomics/finalize.ts:2,42-47` (import + baris `riskLevel`)
- Modify: `lib/ergonomics/finalize.test.ts:1-3,28-31` (import + satu test)

**Interfaces:**
- Consumes: `riskLevelForTotal`, `maxPoints` dari `./scoring` (Task 2).
- Produces: `finalizeAssessment` (signature tidak berubah), `FinalizedAssessment`, `ManualParamValues` (tidak berubah).

- [ ] **Step 1: Tulis test yang gagal**

Ganti seluruh isi `lib/ergonomics/finalize.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { finalizeAssessment } from './finalize';
import { maxPoints, riskLevelForTotal } from './scoring';
import type { RunningStats } from './aggregate';

function stats(p95: number): RunningStats {
  return { count: 100, min: 0, max: p95, mean: p95 / 2, p95 };
}

describe('finalizeAssessment', () => {
  it('menggabungkan computed (p95) dan manual menjadi 6 ParamScore', () => {
    const result = finalizeAssessment(
      { H1: stats(40), H2: stats(80) },
      { H3: 90, H9: 0, E1: false, E2: 0 },
    );
    expect(result.params).toHaveLength(6);
    expect(result.maxScore).toBe(maxPoints());
    expect(result.totalScore).toBeGreaterThanOrEqual(0);
  });

  it('E1 true dikonversi menjadi 1 sebelum discoring', () => {
    const withTrue = finalizeAssessment({}, { H3: 0, H9: 0, E1: true, E2: 0 });
    const withFalse = finalizeAssessment({}, { H3: 0, H9: 0, E1: false, E2: 0 });
    expect(withTrue.params.find((p) => p.code === 'E1')!.value).toBe(1);
    expect(withFalse.params.find((p) => p.code === 'E1')!.value).toBe(0);
  });

  it('riskLevel konsisten dengan riskLevelForTotal(totalScore, maxScore)', () => {
    const result = finalizeAssessment({}, { H3: 999, H9: 999, E1: true, E2: 2 });
    expect(result.riskLevel).toBe(riskLevelForTotal(result.totalScore, result.maxScore));
  });

  it('parameter computed yang tidak ada statistiknya tidak ikut di params', () => {
    const result = finalizeAssessment({ H1: stats(10) }, { H3: 0, H9: 0, E1: false, E2: 0 });
    const codes = result.params.map((p) => p.code);
    expect(codes).toContain('H1');
    expect(codes).not.toContain('H2');
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npx vitest run lib/ergonomics/finalize.test.ts`
Expected: FAIL (kompilasi) — `riskLevelForTotal` belum diimpor `finalize.ts`.

- [ ] **Step 3: Implementasi**

Ganti seluruh isi `lib/ergonomics/finalize.ts`:

```ts
import { PARAM_CODES, type ParamCode } from './parameters';
import { scoreParam, maxPoints, riskLevelForTotal, type ParamScore, type RiskLevel } from './scoring';
import type { RunningStats } from './aggregate';

export interface ManualParamValues {
  H3: number;
  H9: number;
  E1: boolean;
  E2: 0 | 1 | 2;
}

export interface FinalizedAssessment {
  params: ParamScore[];
  totalScore: number;
  maxScore: number;
  riskLevel: RiskLevel;
}

/**
 * Menggabungkan statistik agregasi parameter computed (nilai p95) dengan
 * nilai parameter manual menjadi skor akhir. Murni — tidak menyentuh
 * kamera atau database.
 */
export function finalizeAssessment(
  computedStats: Partial<Record<ParamCode, RunningStats>>,
  manual: ManualParamValues,
): FinalizedAssessment {
  const params: ParamScore[] = [];

  for (const code of PARAM_CODES) {
    const stats = computedStats[code];
    if (stats) {
      params.push(scoreParam(code, stats.p95));
    }
  }
  params.push(scoreParam('H3', manual.H3));
  params.push(scoreParam('H9', manual.H9));
  params.push(scoreParam('E1', manual.E1 ? 1 : 0));
  params.push(scoreParam('E2', manual.E2));

  const totalScore = params.reduce((sum, p) => sum + p.points, 0);
  const maxScore = maxPoints();
  return {
    params,
    totalScore,
    maxScore,
    riskLevel: riskLevelForTotal(totalScore, maxScore),
  };
}
```

- [ ] **Step 4: Jalankan test, pastikan lolos**

Run: `npx vitest run lib/ergonomics/finalize.test.ts`
Expected: semua PASS.

- [ ] **Step 5: Jalankan suite penuh + type-check**

Run: `npx vitest run && npx tsc --noEmit`
Expected: SEMUA test proyek lolos (thresholds, scoring, finalize, radar-data sudah benar; sisanya belum tersentuh task ini sehingga masih hijau seperti sebelumnya), `tsc` bersih TANPA error (Task 1-3 menutup semua konsumen `riskLevelForPoints`/`Band` lama).

- [ ] **Step 6: Verifikasi tsconfig.json, lalu commit**

```bash
git status && git diff tsconfig.json
git add lib/ergonomics/finalize.ts lib/ergonomics/finalize.test.ts
git commit -m "feat: finalizeAssessment pakai riskLevelForTotal (skala persentase)"
```

---

### Task 4: Hapus field `unverified` dari skema — per-parameter, bukan per-asesmen

**Files:**
- Modify: `lib/db/schema.ts:16` (hapus baris `unverified: boolean;`)
- Modify: `hooks/usePoseAssessment.ts` (hapus baris `unverified: true,` di `stop()`)
- Modify: `lib/db/repository.test.ts:12` (hapus `unverified: true,` dari fixture)

**Interfaces:**
- Consumes: tidak ada yang baru.
- Produces: `StoredAssessment` tanpa field `unverified` — Task 5, 6, 7 akan pakai `isUnverified(code)` dari `lib/ergonomics/thresholds.ts` (Task 1) sebagai gantinya, per parameter bukan per asesmen.

**Catatan:** field `unverified` BUKAN bagian dari index Dexie (`'++id, operatorId, timestamp, riskLevel'` di `lib/db/repository.ts`) — menghapusnya dari interface TypeScript murni perubahan level-tipe, TIDAK perlu bump versi Dexie.

- [ ] **Step 1: Hapus field dari schema**

Di `lib/db/schema.ts`, hapus baris:
```ts
  unverified: boolean;
```
File hasil akhir:
```ts
import type { ParamScore } from '../ergonomics/scoring';
import type { Zone } from '../workspace/zones';
import type { Calibration } from '../workspace/calibration';

export interface StoredAssessment {
  id?: number;
  operatorId: string;
  operatorName: string;
  department: string;
  taskDesc: string;
  timestamp: string;
  durationSeconds: number;
  totalScore: number;
  maxScore: number;
  riskLevel: string;
  calibration: Calibration;
  zones: Zone[];
  params: ParamScore[];
  recommendations: string[];
}
```

- [ ] **Step 2: Hapus dari call site di hook kamera**

Di `hooks/usePoseAssessment.ts`, di dalam `stop()`, hapus baris `unverified: true,` dari objek yang dikirim ke `saveAssessment`:
```ts
      const id = await saveAssessment({
        operatorId: store.operator?.operatorId ?? '',
        operatorName: store.operator?.operatorName ?? '',
        department: store.operator?.department ?? '',
        taskDesc: store.operator?.taskDesc ?? '',
        timestamp: new Date().toISOString(),
        durationSeconds,
        totalScore,
        maxScore,
        riskLevel,
        calibration: workspace.calibration,
        zones: workspace.zones,
        params,
        recommendations: generateRecommendations(params),
      });
```

- [ ] **Step 3: Hapus dari fixture test repository**

Di `lib/db/repository.test.ts`, fungsi `sample()`, hapus `unverified: true,`:
```ts
function sample(operatorId: string): StoredAssessment {
  return {
    operatorId, operatorName: 'Budi', department: 'Assembly', taskDesc: '',
    timestamp: new Date().toISOString(), durationSeconds: 60,
    totalScore: 4, maxScore: 39, riskLevel: 'Warning',
    calibration: { pxPerCm: 10 }, zones: [], params: [], recommendations: [],
  };
}
```

- [ ] **Step 4: Jalankan test yang tersentuh**

Run: `npx vitest run lib/db/repository.test.ts`
Expected: semua PASS (4 test tidak berubah perilakunya, cuma fixture yang disesuaikan).

- [ ] **Step 5: Verifikasi type-check + build (WAJIB — menyentuh hook kamera)**

Run: `npx tsc --noEmit`
Expected: tidak ada error (akan ADA error kalau ada file lain yang masih membaca `assessment.unverified` — kalau muncul, itu berarti Task 5/6/7 belum jalan; untuk task INI saja, error di `app/results/page.tsx`/`lib/export/csv.ts`/`lib/export/pdf.ts` yang masih membaca `.unverified` adalah WAJAR dan akan hilang setelah task-task tersebut).

Run: `npm run build`
Expected: build boleh GAGAL di titik ini kalau Task 5/6/7 belum jalan (karena `app/results/page.tsx` dkk masih mereferensikan `assessment.unverified` yang sudah dihapus) — itu wajar untuk urutan task ini. Kalau plan dieksekusi task-demi-task oleh implementer terpisah, JANGAN block di kegagalan build di sini; lanjutkan ke Task 5-7 sebelum verifikasi build akhir. Kalau plan dieksekusi manual satu sesi berurutan, boleh skip build check di task ini dan cukup jalankan sekali di akhir Task 7.

- [ ] **Step 6: Verifikasi tsconfig.json, lalu commit**

```bash
git status && git diff tsconfig.json
git add lib/db/schema.ts hooks/usePoseAssessment.ts lib/db/repository.test.ts
git commit -m "refactor: hapus field unverified dari StoredAssessment (diganti isUnverified per-parameter)"
```

---

### Task 5: `lib/export/csv.ts` — kolom "Tervalidasi" per parameter

**Files:**
- Modify: `lib/export/csv.ts` (rewrite penuh)
- Modify: `lib/export/csv.test.ts` (rewrite penuh)

**Interfaces:**
- Consumes: `isUnverified` dari `lib/ergonomics/thresholds.ts` (Task 1), `StoredAssessment` tanpa `unverified` (Task 4).
- Produces: `assessmentToCsv` (signature tidak berubah).

- [ ] **Step 1: Tulis test yang gagal**

Ganti seluruh isi `lib/export/csv.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { assessmentToCsv } from './csv';
import type { StoredAssessment } from '../db/schema';

function sample(): StoredAssessment {
  return {
    operatorId: 'OP1', operatorName: 'Budi, Santoso', department: 'Assembly',
    taskDesc: '', timestamp: '2026-07-18T10:00:00.000Z', durationSeconds: 300,
    totalScore: 5, maxScore: 63, riskLevel: 'Light Risk',
    calibration: { pxPerCm: 10 }, zones: [],
    params: [
      { code: 'H1', value: 45.2, category: 'A', risk: 'Optimal', points: 0 },
      { code: 'E1', value: 0, category: 'A', risk: 'Optimal', points: 0 },
    ],
    recommendations: [],
  };
}

describe('assessmentToCsv', () => {
  it('menyertakan baris metadata dan header tabel parameter dengan kolom Tervalidasi', () => {
    const csv = assessmentToCsv(sample());
    expect(csv).toContain('OP1');
    expect(csv).toContain('Kode,Nama,Nilai,Satuan,Kategori,Poin,Risiko,Tervalidasi');
  });

  it('membungkus field yang mengandung koma dengan tanda kutip', () => {
    const csv = assessmentToCsv(sample());
    expect(csv).toContain('"Budi, Santoso"');
  });

  it('menandai parameter tervalidasi (H1) dengan "Ya" dan yang belum (E1) dengan "Tidak"', () => {
    const csv = assessmentToCsv(sample());
    expect(csv).toContain('H1,Jarak Pengambilan Benda Kerja,45.2,cm,A,0,Optimal,Ya');
    expect(csv).toContain('E1,Gerakan Mencari Benda,0,boolean,A,0,Optimal,Tidak');
  });

  it('menyertakan baris ringkasan jumlah parameter tervalidasi', () => {
    const csv = assessmentToCsv(sample());
    expect(csv).toContain('1 dari 2 parameter tervalidasi terhadap standar MME');
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npx vitest run lib/export/csv.test.ts`
Expected: FAIL — kolom "Tervalidasi" belum ada, `sample()` tidak lagi punya `unverified` (sudah cocok dengan tipe baru dari Task 4).

- [ ] **Step 3: Implementasi**

Ganti seluruh isi `lib/export/csv.ts`:

```ts
import type { StoredAssessment } from '../db/schema';
import { PARAMETERS } from '../ergonomics/parameters';
import { isUnverified } from '../ergonomics/thresholds';

function escapeCsvField(value: string | number | boolean): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function csvRow(fields: (string | number | boolean)[]): string {
  return fields.map(escapeCsvField).join(',');
}

/**
 * Mengubah satu StoredAssessment menjadi string CSV: baris metadata,
 * baris ringkasan validasi, baris kosong, lalu tabel 17 parameter dengan
 * kolom "Tervalidasi" per baris (bukan satu flag untuk seluruh asesmen
 * seperti sebelum Rencana 4). Murni -- tidak menyentuh Blob/download
 * browser (itu tugas pemanggil, lihat lib/export/download.ts).
 */
export function assessmentToCsv(a: StoredAssessment): string {
  const lines: string[] = [];

  lines.push(csvRow([
    'Operator ID', 'Nama Operator', 'Departemen', 'Waktu', 'Durasi (detik)',
    'Skor Total', 'Skor Maksimum', 'Level Risiko',
  ]));
  lines.push(csvRow([
    a.operatorId, a.operatorName, a.department, a.timestamp, a.durationSeconds,
    a.totalScore, a.maxScore, a.riskLevel,
  ]));
  lines.push('');

  const verifiedCount = a.params.filter((p) => !isUnverified(p.code)).length;
  lines.push(csvRow([`${verifiedCount} dari ${a.params.length} parameter tervalidasi terhadap standar MME`]));
  lines.push('');

  lines.push(csvRow(['Kode', 'Nama', 'Nilai', 'Satuan', 'Kategori', 'Poin', 'Risiko', 'Tervalidasi']));
  for (const p of a.params) {
    const meta = PARAMETERS[p.code];
    lines.push(csvRow([
      p.code, meta.name, p.value, meta.unit, p.category, p.points, p.risk,
      isUnverified(p.code) ? 'Tidak' : 'Ya',
    ]));
  }

  return lines.join('\n');
}
```

- [ ] **Step 4: Jalankan test, pastikan lolos**

Run: `npx vitest run lib/export/csv.test.ts`
Expected: semua PASS.

- [ ] **Step 5: Verifikasi type-check**

Run: `npx tsc --noEmit`
Expected: tidak ada error di `lib/export/csv.ts`/`csv.test.ts` (error tersisa, kalau ada, harus di `pdf.ts`/`app/results/page.tsx` yang belum disentuh — beres di Task 6-7).

- [ ] **Step 6: Verifikasi tsconfig.json, lalu commit**

```bash
git status && git diff tsconfig.json
git add lib/export/csv.ts lib/export/csv.test.ts
git commit -m "feat: kolom Tervalidasi per-parameter di CSV (ganti flag unverified per-asesmen)"
```

---

### Task 6: `lib/export/pdf.ts` — kolom & ringkasan validasi per-parameter

**Files:**
- Modify: `lib/export/pdf.ts` (rewrite penuh)

**Interfaces:**
- Consumes: `isUnverified` dari `lib/ergonomics/thresholds.ts` (Task 1), `StoredAssessment` tanpa `unverified` (Task 4).
- Produces: `assessmentToPdf` (signature tidak berubah).

**Catatan verifikasi:** TIDAK di-TDD (konvensi proyek — kode yang menyentuh jsPDF/Blob diverifikasi lewat `tsc`, bukan Vitest).

- [ ] **Step 1: Implementasi**

Ganti seluruh isi `lib/export/pdf.ts`:

```ts
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { StoredAssessment } from '../db/schema';
import { PARAMETERS } from '../ergonomics/parameters';
import { isUnverified } from '../ergonomics/thresholds';

/**
 * Mengubah StoredAssessment jadi PDF (Blob): header teks + ringkasan
 * validasi + tabel 17 parameter (kolom "Tervalidasi" per baris) + daftar
 * rekomendasi. Tidak menyertakan gambar radar chart (keputusan spec
 * Rencana 3). Status validasi kini per-parameter, bukan satu flag untuk
 * seluruh asesmen (lihat spec Rencana 4).
 */
export function assessmentToPdf(a: StoredAssessment): Blob {
  const doc = new jsPDF();

  doc.setFontSize(16);
  doc.text('Laporan Asesmen Ergonomi', 14, 18);
  doc.setFontSize(10);
  doc.text(`Operator: ${a.operatorName} (${a.operatorId})`, 14, 28);
  doc.text(`Departemen: ${a.department}`, 14, 34);
  doc.text(`Waktu: ${new Date(a.timestamp).toLocaleString('id-ID')}`, 14, 40);
  doc.text(`Durasi: ${Math.floor(a.durationSeconds / 60)}m ${a.durationSeconds % 60}d`, 14, 46);
  doc.text(`Skor: ${a.totalScore} / ${a.maxScore} (${a.riskLevel})`, 14, 52);

  const verifiedCount = a.params.filter((p) => !isUnverified(p.code)).length;
  doc.setTextColor(180, 83, 9);
  doc.text(`${verifiedCount} dari ${a.params.length} parameter tervalidasi terhadap standar MME`, 14, 58);
  doc.setTextColor(0, 0, 0);

  autoTable(doc, {
    startY: 65,
    head: [['Kode', 'Nama', 'Nilai', 'Satuan', 'Kategori', 'Poin', 'Risiko', 'Tervalidasi']],
    body: a.params.map((p) => [
      p.code, PARAMETERS[p.code].name, String(p.value), PARAMETERS[p.code].unit,
      p.category, String(p.points), p.risk, isUnverified(p.code) ? 'Tidak' : 'Ya',
    ]),
  });

  doc.addPage();
  doc.setFontSize(12);
  doc.text('Rekomendasi', 14, 18);
  doc.setFontSize(10);
  a.recommendations.forEach((rec, i) => {
    doc.text(`- ${rec}`, 14, 28 + i * 8, { maxWidth: 180 });
  });

  return doc.output('blob');
}
```

- [ ] **Step 2: Verifikasi type-check**

Run: `npx tsc --noEmit`
Expected: tidak ada error di `lib/export/pdf.ts` (error tersisa, kalau ada, harus di `app/results/page.tsx` — beres di Task 7).

- [ ] **Step 3: Verifikasi tsconfig.json, lalu commit**

```bash
git status && git diff tsconfig.json
git add lib/export/pdf.ts
git commit -m "feat: kolom Tervalidasi per-parameter di PDF (ganti flag unverified per-asesmen)"
```

---

### Task 7: `app/results/page.tsx` + `app/history/page.tsx` — RiskLevel Critical & penanda validasi

**Files:**
- Modify: `app/results/page.tsx` (import baru, `RISK_STYLE` +Critical, hapus banner unverified lama, tambah ringkasan + penanda per-baris)
- Modify: `app/history/page.tsx:9` (`RISK_LEVELS` +Critical)

**Interfaces:**
- Consumes: `isUnverified` dari `@/lib/ergonomics/thresholds` (Task 1), `StoredAssessment` tanpa `unverified` (Task 4).
- Produces: tidak ada API baru — cuma perubahan tampilan.

**Catatan verifikasi:** TIDAK di-TDD (halaman/DOM). WAJIB `npm run build` (menyentuh 2 halaman existing + tipe `RiskLevel` bertambah nilai).

- [ ] **Step 1: Tambah import & entri Critical di `RISK_STYLE`**

Di `app/results/page.tsx`, ganti baris import dan konstanta di bagian atas:

```tsx
'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { getAssessment } from '@/lib/db/repository';
import type { StoredAssessment } from '@/lib/db/schema';
import { PARAMETERS } from '@/lib/ergonomics/parameters';
import { isUnverified } from '@/lib/ergonomics/thresholds';
import { toRadarPoints } from '@/lib/ergonomics/radar-data';
import { RadarChart } from '@/components/RadarChart';
import { assessmentToCsv } from '@/lib/export/csv';
import { assessmentToPdf } from '@/lib/export/pdf';
import { downloadBlob } from '@/lib/export/download';

const RISK_STYLE: Record<string, { color: string; icon: string }> = {
  Optimal: { color: '#10b981', icon: '✓' },
  'Light Risk': { color: '#f59e0b', icon: '!' },
  'Medium Risk': { color: '#f97316', icon: '!!' },
  'High Risk': { color: '#ef4444', icon: '✕' },
  Critical: { color: '#991b1b', icon: '☠' },
};
```

- [ ] **Step 2: Hitung `verifiedCount`, hapus banner unverified lama**

Di dalam `ResultsContent`, ganti baris:
```tsx
  const riskStyle = RISK_STYLE[assessment.riskLevel] ?? RISK_STYLE.Optimal;
  const radarPoints = toRadarPoints(assessment.params);
```
menjadi:
```tsx
  const riskStyle = RISK_STYLE[assessment.riskLevel] ?? RISK_STYLE.Optimal;
  const radarPoints = toRadarPoints(assessment.params);
  const verifiedCount = assessment.params.filter((p) => !isUnverified(p.code)).length;
```

Lalu hapus SELURUH blok ini (banner besar lama):
```tsx
      {assessment.unverified && (
        <div className="bg-amber-900/50 border border-amber-700 rounded-lg p-4 mb-6">
          &#9888; <strong>Belum Tervalidasi</strong> — ambang batas &amp; rumus parameter belum
          dikonfirmasi terhadap dokumen standar resmi. Gunakan sebagai indikasi awal,
          bukan keputusan final.
        </div>
      )}
```
ganti dengan ringkasan satu baris:
```tsx
      <p className="text-sm text-slate-400 mb-6">
        {verifiedCount} dari {assessment.params.length} parameter tervalidasi terhadap standar MME
        (lihat <code className="text-slate-300">docs/reference/mme-ergonomic-standard.xls</code>).
      </p>
```

- [ ] **Step 3: Tambah penanda per-baris di tabel parameter**

Di dalam `<tbody>`, ganti:
```tsx
                  <td className="p-2 font-mono">{p.code}</td>
```
menjadi:
```tsx
                  <td className="p-2 font-mono">
                    {p.code}
                    {isUnverified(p.code) && (
                      <span title="Belum tervalidasi terhadap standar MME" className="text-amber-500 ml-1">⚠</span>
                    )}
                  </td>
```

- [ ] **Step 4: Tambah Critical di `RISK_LEVELS` filter `/history`**

Di `app/history/page.tsx`, ganti baris:
```tsx
const RISK_LEVELS: RiskLevel[] = ['Optimal', 'Light Risk', 'Medium Risk', 'High Risk'];
```
menjadi:
```tsx
const RISK_LEVELS: RiskLevel[] = ['Optimal', 'Light Risk', 'Medium Risk', 'High Risk', 'Critical'];
```

- [ ] **Step 5: Verifikasi type-check**

Run: `npx tsc --noEmit`
Expected: TIDAK ADA error di seluruh proyek (task ini menutup SEMUA konsumen `assessment.unverified` yang tersisa dari Task 4).

- [ ] **Step 6: Jalankan suite penuh**

Run: `npx vitest run`
Expected: SEMUA test proyek lolos.

- [ ] **Step 7: Verifikasi manual & build (WAJIB)**

Run: `npm run dev`, buka `/results?id=<id asesmen yang ada>` (kalau tersedia dari sesi sebelumnya) — cek ringkasan "X dari Y parameter tervalidasi" tampil, ikon ⚠ muncul di baris H8/E1/E2 (dan bukan di baris lain), warna+ikon "Critical" tampil benar kalau ada data dengan riskLevel itu (kalau tidak ada data uji dengan riskLevel Critical, cukup pastikan tidak error). Buka `/history`, cek dropdown filter risiko sekarang punya opsi "Critical".

Run: `npm run build` (WAJIB).
Expected: sukses, semua rute ter-prerender tanpa error.

- [ ] **Step 8: Verifikasi tsconfig.json, lalu commit**

```bash
git status && git diff tsconfig.json
git add app/results/page.tsx app/history/page.tsx
git commit -m "feat: penanda validasi per-parameter + level risiko Critical di /results dan /history"
```

---

## Setelah Semua Task Selesai

Dispatch final whole-branch review (model paling capable) mencakup rentang commit dari Task 1 sampai Task 7, dengan fokus tambahan:
- Konsistensi numerik: hand-trace ulang H2 (tumpang tindih) dan H3 (presisi 134.9) terhadap raw dump sheet MME_S1-1.
- Konfirmasi `maxPoints()` benar-benar 63 lewat perhitungan independen reviewer.
- Konfirmasi tidak ada sisa referensi ke `assessment.unverified`/`riskLevelForPoints` di seluruh codebase (`grep`/pencarian teks).
- Konfirmasi `RISK_STYLE`/`RISK_LEVELS` di SEMUA halaman (bukan cuma `/results`/`/history`) sudah menghitung kemungkinan nilai `'Critical'`.
