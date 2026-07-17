export interface Point {
  x: number;
  y: number;
}

export interface Calibration {
  pxPerCm: number;
}

export function pixelDistance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function calibrate(a: Point, b: Point, realCm: number): Calibration {
  if (realCm <= 0) {
    throw new Error('Panjang nyata harus lebih dari nol');
  }
  const px = pixelDistance(a, b);
  if (px === 0) {
    throw new Error('Dua titik kalibrasi tidak boleh berimpit');
  }
  return { pxPerCm: px / realCm };
}

export function pxToCm(px: number, cal: Calibration): number {
  return px / cal.pxPerCm;
}
