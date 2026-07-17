import { describe, it, expect } from 'vitest';
import { pixelDistance, calibrate, pxToCm } from './calibration';

describe('calibration', () => {
  it('menghitung jarak euclidean', () => {
    expect(pixelDistance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
  });

  it('menurunkan rasio pixel per cm', () => {
    // 300 px = 30 cm → 10 px/cm
    const cal = calibrate({ x: 0, y: 0 }, { x: 300, y: 0 }, 30);
    expect(cal.pxPerCm).toBeCloseTo(10, 5);
  });

  it('mengubah pixel ke cm', () => {
    const cal = calibrate({ x: 0, y: 0 }, { x: 300, y: 0 }, 30);
    expect(pxToCm(150, cal)).toBeCloseTo(15, 5);
  });

  it('menolak panjang nyata nol atau negatif', () => {
    expect(() => calibrate({ x: 0, y: 0 }, { x: 300, y: 0 }, 0)).toThrow();
    expect(() => calibrate({ x: 0, y: 0 }, { x: 300, y: 0 }, -5)).toThrow();
  });

  it('menolak dua titik berimpit', () => {
    expect(() => calibrate({ x: 5, y: 5 }, { x: 5, y: 5 }, 30)).toThrow();
  });
});
