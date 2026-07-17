import type { ParamCode } from './parameters';

export type Provenance = 'UNVERIFIED' | { doc: string; page: number };

export interface Band {
  max: number;
  category: 'A' | 'A1' | 'A2';
  points: 0 | 1 | 2 | 3;
}

export interface ThresholdTable {
  provenance: Provenance;
  bands: Band[];
}

/**
 * CATATAN PROVENANCE: seluruh angka di bawah berasal dari kode vanilla lama
 * (app.js getRiskCategory), diurutkan menaik agar logika band tidak
 * menghasilkan cabang mati (memperbaiki temuan #3). Nilainya BELUM
 * tervalidasi terhadap dokumen standar mana pun — karena itu 'UNVERIFIED'.
 * Begitu dokumen standar tersedia: ganti bands & provenance, hapus catatan ini.
 */
const U: Provenance = 'UNVERIFIED';

// Band untuk parameter jarak/tinggi bertipe H (poin 0..3).
function hBands(t: [number, number, number]): Band[] {
  return [
    { max: t[0], category: 'A', points: 0 },
    { max: t[1], category: 'A1', points: 1 },
    { max: t[2], category: 'A2', points: 2 },
    { max: Infinity, category: 'A2', points: 3 },
  ];
}

// Band untuk parameter sudut/langkah B & F (poin 0..2).
function bfBands(t: [number, number]): Band[] {
  return [
    { max: t[0], category: 'A', points: 0 },
    { max: t[1], category: 'A', points: 1 },
    { max: Infinity, category: 'A', points: 2 },
  ];
}

export const THRESHOLDS: Record<ParamCode, ThresholdTable> = {
  H1: { provenance: U, bands: hBands([50, 60, 70]) },
  H2: { provenance: U, bands: hBands([85, 95, 105]) },
  H3: { provenance: U, bands: hBands([95, 105, 115]) },
  H4: { provenance: U, bands: hBands([50, 60, 70]) },
  H5: { provenance: U, bands: hBands([85, 95, 110]) },
  H6: { provenance: U, bands: hBands([50, 60, 70]) },
  H7: { provenance: U, bands: hBands([85, 95, 110]) },
  H8: { provenance: U, bands: hBands([10, 20, 30]) },
  H9: { provenance: U, bands: hBands([0, 1, 2]) },
  B1: { provenance: U, bands: bfBands([5, 45]) },
  B2: { provenance: U, bands: bfBands([5, 45]) },
  F1: { provenance: U, bands: bfBands([0, 1]) },
  F2: { provenance: U, bands: bfBands([5, 45]) },
  F3: { provenance: U, bands: bfBands([0, 1]) },
  F4: { provenance: U, bands: bfBands([5, 45]) },
  E1: { provenance: U, bands: bfBands([0, 1]) },
  E2: { provenance: U, bands: bfBands([0, 1]) },
};

export function assertBandsSorted(code: ParamCode, table: ThresholdTable): void {
  const { bands } = table;
  for (let i = 1; i < bands.length; i++) {
    if (bands[i].max <= bands[i - 1].max) {
      throw new Error(
        `Threshold ${code}: bands harus urut menaik, ` +
          `tapi bands[${i}].max=${bands[i].max} <= bands[${i - 1}].max=${bands[i - 1].max}`,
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
