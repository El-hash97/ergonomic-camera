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

  it('semua bands urut menaik berdasarkan max', () => {
    expect(() => validateAllThresholds()).not.toThrow();
  });

  it('assertBandsSorted melempar untuk bands tak urut', () => {
    const bad = { provenance: 'UNVERIFIED' as const, bands: [
      { max: 95, category: 'A' as const, points: 0 as const },
      { max: 75, category: 'A1' as const, points: 1 as const },
    ]};
    expect(() => assertBandsSorted('H2', bad)).toThrow(/urut/i);
  });

  it('menandai semua parameter UNVERIFIED untuk saat ini', () => {
    for (const code of PARAM_CODES) {
      expect(isUnverified(code)).toBe(true);
    }
  });

  it('band terakhir menampung nilai tak terhingga', () => {
    for (const code of PARAM_CODES) {
      const last = THRESHOLDS[code].bands.at(-1)!;
      expect(last.max).toBe(Infinity);
    }
  });
});
