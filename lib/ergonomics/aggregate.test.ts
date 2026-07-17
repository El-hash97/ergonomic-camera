import { describe, it, expect } from 'vitest';
import { ValueAggregator, percentile } from './aggregate';

describe('percentile', () => {
  it('p95 dari 1..100 mendekati 95', () => {
    const arr = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(percentile(arr, 95)).toBeCloseTo(95.05, 1);
  });

  it('p95 tahan terhadap satu outlier tunggal', () => {
    const arr = [...Array.from({ length: 99 }, () => 10), 1000].sort((a, b) => a - b);
    // 99 nilai 10 + 1 outlier → p95 tetap 10, bukan 1000
    expect(percentile(arr, 95)).toBe(10);
  });

  it('percentile pada array kosong mengembalikan 0', () => {
    expect(percentile([], 95)).toBe(0);
  });
});

describe('ValueAggregator', () => {
  it('melacak min/max/mean/p95', () => {
    const agg = new ValueAggregator();
    for (let i = 1; i <= 100; i++) agg.push(i);
    const s = agg.stats();
    expect(s.count).toBe(100);
    expect(s.min).toBe(1);
    expect(s.max).toBe(100);
    expect(s.mean).toBeCloseTo(50.5, 1);
    expect(s.p95).toBeCloseTo(95.05, 1);
  });

  it('tidak menyimpan lebih dari capacity nilai', () => {
    const agg = new ValueAggregator(64);
    for (let i = 0; i < 10000; i++) agg.push(i);
    const s = agg.stats();
    expect(s.count).toBe(10000); // count tetap akurat
    expect(agg.capacity).toBe(64);          // memori terbatas
    expect(s.min).toBe(0);
    expect(s.max).toBe(9999);
    expect(s.mean).toBeCloseTo(4999.5, 1);
  });

  it('mengembalikan stats yang benar setelah satu push', () => {
    const agg = new ValueAggregator();
    agg.push(42);
    const s = agg.stats();
    expect(s.count).toBe(1);
    expect(s.min).toBe(42);
    expect(s.max).toBe(42);
    expect(s.mean).toBe(42);
    expect(s.p95).toBe(42);
  });
});
