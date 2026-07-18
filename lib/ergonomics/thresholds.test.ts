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
