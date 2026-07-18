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
    expect(toRadarPoints([score('H2', 3)])[0].percent).toBe(0);
  });

  it('menormalisasi per-kode, bukan skala seragam', () => {
    const [b1, h2] = toRadarPoints([score('B1', 1), score('H2', 1)]);
    expect(b1.percent).toBeCloseTo(50, 1);
    expect(h2.percent).toBeCloseTo(66.67, 1);
  });
});
