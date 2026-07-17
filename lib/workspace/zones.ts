import type { Point } from './calibration';

export type ZoneKind = 'part_bin' | 'assembly' | 'tool';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Zone {
  kind: ZoneKind;
  rect: Rect;
}

export function pointInRect(p: Point, r: Rect, margin = 0): boolean {
  return (
    p.x >= r.x - margin &&
    p.x <= r.x + r.w + margin &&
    p.y >= r.y - margin &&
    p.y <= r.y + r.h + margin
  );
}

export function zoneAt(p: Point, zones: Zone[], margin = 0): ZoneKind | null {
  const found = zones.find((z) => pointInRect(p, z.rect, margin));
  return found ? found.kind : null;
}

export function centerOf(r: Rect): Point {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}
