import { PARAM_CODES, type ParamCode } from './parameters';
import { scoreParam, maxPoints, riskLevelForTotal, type ParamScore, type RiskLevel } from './scoring';
import type { RunningStats } from './aggregate';

export interface ManualParamValues {
  H3: number;
  H9: number;
  E1: boolean;
  E2: 0 | 1 | 2;
}

export interface FinalizedAssessment {
  params: ParamScore[];
  totalScore: number;
  maxScore: number;
  riskLevel: RiskLevel;
}

/**
 * Menggabungkan statistik agregasi parameter computed (nilai p95) dengan
 * nilai parameter manual menjadi skor akhir. Murni — tidak menyentuh
 * kamera atau database.
 */
export function finalizeAssessment(
  computedStats: Partial<Record<ParamCode, RunningStats>>,
  manual: ManualParamValues,
): FinalizedAssessment {
  const params: ParamScore[] = [];

  for (const code of PARAM_CODES) {
    const stats = computedStats[code];
    if (stats) {
      params.push(scoreParam(code, stats.p95));
    }
  }
  params.push(scoreParam('H3', manual.H3));
  params.push(scoreParam('H9', manual.H9));
  params.push(scoreParam('E1', manual.E1 ? 1 : 0));
  params.push(scoreParam('E2', manual.E2));

  const totalScore = params.reduce((sum, p) => sum + p.points, 0);
  const maxScore = maxPoints();
  return {
    params,
    totalScore,
    maxScore,
    riskLevel: riskLevelForTotal(totalScore, maxScore),
  };
}
