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
