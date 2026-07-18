import { describe, it, expect } from 'vitest';
import { scoreParam, maxPoints, maxPointsForCode, riskLevelForPoints } from './scoring';
import { PARAM_CODES } from './parameters';

describe('scoreParam', () => {
  it('memberi 0 poin untuk nilai di band pertama', () => {
    // H2 hBands([85,95,105]): value 80 < 85 → poin 0
    const s = scoreParam('H2', 80);
    expect(s.points).toBe(0);
    expect(s.risk).toBe('Optimal');
  });

  it('memilih band tengah dengan benar (fix cabang mati #3)', () => {
    // H2: value 100 → band ke-3 (max 105) → poin 2
    expect(scoreParam('H2', 100).points).toBe(2);
  });

  it('memberi poin maksimum untuk nilai melebihi semua band', () => {
    expect(scoreParam('H2', 999).points).toBe(3);
  });

  it('nilai tepat di batas max masuk band berikutnya', () => {
    // band pakai perbandingan value < max; value == 85 bukan < 85 → band ke-2
    expect(scoreParam('H2', 85).points).toBe(1);
  });
});

describe('maxPoints', () => {
  it('menjumlahkan poin tertinggi tiap parameter, bukan hardcode 16', () => {
    // 9 param H × 3 + 6 param B/F × 2 + E1 2 + E2 2 ... dihitung dari tabel
    expect(maxPoints()).toBeGreaterThan(16);
    expect(Number.isInteger(maxPoints())).toBe(true);
  });
});

describe('riskLevelForPoints', () => {
  it('memetakan poin ke level risiko', () => {
    expect(riskLevelForPoints(0)).toBe('Optimal');
    expect(riskLevelForPoints(1)).toBe('Light Risk');
    expect(riskLevelForPoints(2)).toBe('Medium Risk');
    expect(riskLevelForPoints(3)).toBe('High Risk');
  });
});

describe('maxPointsForCode', () => {
  it('mengembalikan poin band tertinggi untuk satu kode', () => {
    expect(maxPointsForCode('H2')).toBe(3);
    expect(maxPointsForCode('B1')).toBe(2);
  });

  it('maxPoints() adalah jumlah maxPointsForCode semua kode', () => {
    const sum = PARAM_CODES.reduce((s, c) => s + maxPointsForCode(c), 0);
    expect(maxPoints()).toBe(sum);
  });
});
