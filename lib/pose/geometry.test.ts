import { describe, it, expect } from 'vitest';
import {
  getKeypoint, isConfident, betterOf, angleOfLine, rotationBetween, bendAngle,
  type Pose, type Keypoint,
} from './geometry';

function kp(name: string, x: number, y: number, score = 0.9): Keypoint {
  return { name, x, y, score };
}

describe('getKeypoint', () => {
  it('menemukan keypoint berdasarkan nama', () => {
    const pose: Pose = { keypoints: [kp('nose', 1, 2), kp('left_wrist', 3, 4)], score: 0.9 };
    expect(getKeypoint(pose, 'left_wrist')).toEqual(kp('left_wrist', 3, 4));
  });

  it('mengembalikan undefined jika tidak ada', () => {
    const pose: Pose = { keypoints: [], score: 0 };
    expect(getKeypoint(pose, 'nose')).toBeUndefined();
  });
});

describe('isConfident', () => {
  it('true jika score >= ambang (termasuk batas)', () => {
    expect(isConfident(kp('nose', 0, 0, 0.5), 0.5)).toBe(true);
  });

  it('false jika score di bawah ambang atau keypoint undefined', () => {
    expect(isConfident(kp('nose', 0, 0, 0.4), 0.5)).toBe(false);
    expect(isConfident(undefined, 0.5)).toBe(false);
  });
});

describe('betterOf', () => {
  it('memilih keypoint dengan score lebih tinggi', () => {
    const a = kp('left_wrist', 0, 0, 0.3);
    const b = kp('left_wrist', 1, 1, 0.8);
    expect(betterOf(a, b)).toBe(b);
  });

  it('menangani salah satu undefined', () => {
    const a = kp('left_wrist', 0, 0, 0.3);
    expect(betterOf(a, undefined)).toBe(a);
    expect(betterOf(undefined, a)).toBe(a);
    expect(betterOf(undefined, undefined)).toBeUndefined();
  });
});

describe('angleOfLine', () => {
  it('menghitung sudut garis dalam derajat', () => {
    expect(angleOfLine({ x: 0, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(0, 5);
    expect(angleOfLine({ x: 0, y: 0 }, { x: 0, y: 1 })).toBeCloseTo(90, 5);
    expect(angleOfLine({ x: 0, y: 0 }, { x: -1, y: 0 })).toBeCloseTo(180, 5);
  });
});

describe('rotationBetween', () => {
  it('mengembalikan selisih absolut dua sudut', () => {
    expect(rotationBetween(10, 40)).toBeCloseTo(30, 5);
    expect(rotationBetween(40, 10)).toBeCloseTo(30, 5);
  });
});

describe('bendAngle', () => {
  it('0 derajat untuk garis vertikal (tegak, tanpa bungkuk)', () => {
    expect(bendAngle({ x: 0, y: 0 }, { x: 0, y: 10 })).toBeCloseTo(0, 5);
  });

  it('90 derajat untuk garis horizontal (bungkuk penuh)', () => {
    expect(bendAngle({ x: 0, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(90, 5);
  });
});
