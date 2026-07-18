import { describe, it, expect } from 'vitest';
import { finalizeAssessment } from './finalize';
import { maxPoints, riskLevelForTotal } from './scoring';
import type { RunningStats } from './aggregate';

function stats(p95: number): RunningStats {
  return { count: 100, min: 0, max: p95, mean: p95 / 2, p95 };
}

describe('finalizeAssessment', () => {
  it('menggabungkan computed (p95) dan manual menjadi 6 ParamScore', () => {
    const result = finalizeAssessment(
      { H1: stats(40), H2: stats(80) },
      { H3: 90, H9: 0, E1: false, E2: 0 },
    );
    expect(result.params).toHaveLength(6);
    expect(result.maxScore).toBe(maxPoints());
    expect(result.totalScore).toBeGreaterThanOrEqual(0);
  });

  it('E1 true dikonversi menjadi 1 sebelum discoring', () => {
    const withTrue = finalizeAssessment({}, { H3: 0, H9: 0, E1: true, E2: 0 });
    const withFalse = finalizeAssessment({}, { H3: 0, H9: 0, E1: false, E2: 0 });
    expect(withTrue.params.find((p) => p.code === 'E1')!.value).toBe(1);
    expect(withFalse.params.find((p) => p.code === 'E1')!.value).toBe(0);
  });

  it('riskLevel konsisten dengan riskLevelForTotal(totalScore, maxScore)', () => {
    const result = finalizeAssessment({}, { H3: 999, H9: 999, E1: true, E2: 2 });
    expect(result.riskLevel).toBe(riskLevelForTotal(result.totalScore, result.maxScore));
  });

  it('parameter computed yang tidak ada statistiknya tidak ikut di params', () => {
    const result = finalizeAssessment({ H1: stats(10) }, { H3: 0, H9: 0, E1: false, E2: 0 });
    const codes = result.params.map((p) => p.code);
    expect(codes).toContain('H1');
    expect(codes).not.toContain('H2');
  });
});
