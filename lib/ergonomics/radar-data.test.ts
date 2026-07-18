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
