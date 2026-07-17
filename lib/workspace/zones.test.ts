import { describe, it, expect } from 'vitest';
import { pointInRect, zoneAt, centerOf, type Zone } from './zones';

const zones: Zone[] = [
  { kind: 'part_bin', rect: { x: 0, y: 0, w: 100, h: 100 } },
  { kind: 'tool', rect: { x: 200, y: 0, w: 100, h: 100 } },
];

describe('zones', () => {
  it('mendeteksi titik di dalam rect', () => {
    expect(pointInRect({ x: 50, y: 50 }, zones[0].rect)).toBe(true);
    expect(pointInRect({ x: 150, y: 50 }, zones[0].rect)).toBe(false);
  });

  it('menghormati margin', () => {
    expect(pointInRect({ x: 110, y: 50 }, zones[0].rect, 20)).toBe(true);
    expect(pointInRect({ x: 110, y: 50 }, zones[0].rect, 0)).toBe(false);
  });

  it('mengembalikan jenis zona di titik', () => {
    expect(zoneAt({ x: 50, y: 50 }, zones)).toBe('part_bin');
    expect(zoneAt({ x: 250, y: 50 }, zones)).toBe('tool');
    expect(zoneAt({ x: 500, y: 500 }, zones)).toBeNull();
  });

  it('menghitung titik tengah rect', () => {
    expect(centerOf({ x: 0, y: 0, w: 100, h: 100 })).toEqual({ x: 50, y: 50 });
  });
});
