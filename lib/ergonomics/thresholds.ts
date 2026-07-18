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
