import type { Point } from '../workspace/calibration';

export interface Keypoint {
  name: string;
  x: number;
  y: number;
  score: number;
}

export interface Pose {
  keypoints: Keypoint[];
  score: number;
}

export function getKeypoint(pose: Pose, name: string): Keypoint | undefined {
  return pose.keypoints.find((kp) => kp.name === name);
}

export function isConfident(kp: Keypoint | undefined, minScore = 0.5): kp is Keypoint {
  return kp !== undefined && kp.score >= minScore;
}

export function betterOf(
  a: Keypoint | undefined,
  b: Keypoint | undefined,
): Keypoint | undefined {
  if (!a) return b;
  if (!b) return a;
  return a.score >= b.score ? a : b;
}

/**
 * Sudut garis a->b dalam derajat via atan2 (0° = horizontal ke kanan).
 * Tidak dinormalisasi ke rentang tertentu — konsisten dengan pendekatan
 * app.js lama. Formula UNVERIFIED (lihat spec desain Rencana 2).
 */
export function angleOfLine(a: Point, b: Point): number {
  return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
}

/** Selisih absolut dua sudut dalam derajat, tanpa normalisasi mod-360. */
export function rotationBetween(angleA: number, angleB: number): number {
  return Math.abs(angleA - angleB);
}

/** Deviasi garis a->b dari vertikal (90°), dalam derajat. */
export function bendAngle(a: Point, b: Point): number {
  return Math.abs(90 - Math.abs(angleOfLine(a, b)));
}
