import { describe, it, expect, beforeEach } from 'vitest';
import { FrameComputer } from './compute';
import type { Pose, Keypoint } from '../pose/geometry';
import type { Zone } from '../workspace/zones';
import type { Calibration } from '../workspace/calibration';

function kp(name: string, x: number, y: number, score = 0.9): Keypoint {
  return { name, x, y, score };
}

function makePose(overrides: Partial<Record<string, [number, number]>> = {}): Pose {
  const base: Record<string, [number, number]> = {
    left_shoulder: [40, 50], right_shoulder: [60, 50],
    left_hip: [42, 100], right_hip: [58, 100],
    left_wrist: [30, 80], right_wrist: [70, 80],
    left_ankle: [40, 200], right_ankle: [60, 200],
    ...overrides,
  };
  const keypoints = Object.entries(base).map(([name, [x, y]]) => kp(name, x, y));
  return { keypoints, score: 0.9 };
}

const calibration: Calibration = { pxPerCm: 10 };

const zones: Zone[] = [
  { kind: 'part_bin', rect: { x: 0, y: 60, w: 34, h: 40 } },
  { kind: 'assembly', rect: { x: 20, y: 90, w: 40, h: 20 } },
  { kind: 'tool', rect: { x: 200, y: 60, w: 40, h: 40 } },
];

describe('FrameComputer', () => {
  let fc: FrameComputer;
  beforeEach(() => { fc = new FrameComputer(); });

  it('idle dan tanpa nilai saat pergelangan tidak di zona mana pun', () => {
    const pose = makePose({ left_wrist: [500, 500], right_wrist: [500, 500] });
    const result = fc.processFrame({ pose, zones, calibration });
    expect(result.phase).toBe('idle');
    expect(result.values).toEqual({});
  });

  it('menghitung H1/H2/F2 (bukan H4) setelah 3 frame di part_bin', () => {
    const pose = makePose();
    fc.processFrame({ pose, zones, calibration });
    fc.processFrame({ pose, zones, calibration });
    const result = fc.processFrame({ pose, zones, calibration });
    expect(result.phase).toBe('picking_part');
    expect(result.values.H1).toBeGreaterThan(0);
    expect(result.values.H2).toBeGreaterThan(0);
    expect(result.values.F2).toBeDefined();
    expect(result.values.H4).toBeUndefined();
  });

  it('menghitung B1/B2/H4/H5 setelah 3 frame di assembly', () => {
    const pose = makePose({ left_wrist: [60, 95], right_wrist: [60, 95] });
    fc.processFrame({ pose, zones, calibration });
    fc.processFrame({ pose, zones, calibration });
    const result = fc.processFrame({ pose, zones, calibration });
    expect(result.phase).toBe('assembling');
    expect(result.values.B1).toBeDefined();
    expect(result.values.B2).toBeDefined();
    expect(result.values.H4).toBeGreaterThan(0);
    expect(result.values.H5).toBeGreaterThan(0);
  });

  it('menghitung H6/H7/H8/F4 (bukan H1) setelah 3 frame di tool', () => {
    const pose = makePose({ left_wrist: [210, 80], right_wrist: [210, 80] });
    fc.processFrame({ pose, zones, calibration });
    fc.processFrame({ pose, zones, calibration });
    const result = fc.processFrame({ pose, zones, calibration });
    expect(result.phase).toBe('picking_tool');
    expect(result.values.H6).toBeGreaterThan(0);
    expect(result.values.H7).toBeGreaterThan(0);
    expect(result.values.H8).toBeGreaterThan(0);
    expect(result.values.F4).toBeDefined();
    expect(result.values.H1).toBeUndefined();
  });

  it('mereset hitungan F1 saat keluar-masuk ulang fase picking_part', () => {
    const partPose = makePose();
    const idlePose = makePose({ left_wrist: [500, 500], right_wrist: [500, 500] });

    fc.processFrame({ pose: partPose, zones, calibration });
    fc.processFrame({ pose: partPose, zones, calibration });
    fc.processFrame({ pose: partPose, zones, calibration });

    const wideStance = makePose({ left_wrist: [30, 80], left_ankle: [0, 200], right_ankle: [200, 200] });
    const narrowStance = makePose({ left_wrist: [30, 80], left_ankle: [90, 200], right_ankle: [110, 200] });
    fc.processFrame({ pose: wideStance, zones, calibration });
    const afterStep = fc.processFrame({ pose: narrowStance, zones, calibration });
    expect(afterStep.values.F1).toBe(1);

    fc.processFrame({ pose: idlePose, zones, calibration });
    fc.processFrame({ pose: idlePose, zones, calibration });
    fc.processFrame({ pose: idlePose, zones, calibration });
    fc.processFrame({ pose: partPose, zones, calibration });
    fc.processFrame({ pose: partPose, zones, calibration });
    const afterReentry = fc.processFrame({ pose: partPose, zones, calibration });
    expect(afterReentry.values.F1).toBe(0);
  });
});
