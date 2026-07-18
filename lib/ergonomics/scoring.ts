import type { ParamCode } from './parameters';
import { PARAM_CODES } from './parameters';
import { THRESHOLDS, type Band } from './thresholds';

export type RiskLevel = 'Optimal' | 'Light Risk' | 'Medium Risk' | 'High Risk';

export interface ParamScore {
  code: ParamCode;
  value: number;
  category: Band['category'];
  risk: RiskLevel;
  points: number;
}

export function riskLevelForPoints(points: number): RiskLevel {
  if (points <= 0) return 'Optimal';
  if (points === 1) return 'Light Risk';
  if (points === 2) return 'Medium Risk';
  return 'High Risk';
}

export function scoreParam(code: ParamCode, value: number): ParamScore {
  const { bands } = THRESHOLDS[code];
  // Band pertama yang max-nya belum terlampaui (value < max).
  const band = bands.find((b) => value < b.max) ?? bands[bands.length - 1];
  return {
    code,
    value,
    category: band.category,
    risk: riskLevelForPoints(band.points),
    points: band.points,
  };
}

/** Poin maksimum satu kode parameter (band tertinggi di THRESHOLDS). */
export function maxPointsForCode(code: ParamCode): number {
  const bands = THRESHOLDS[code].bands;
  return Math.max(...bands.map((b) => b.points));
}

export function maxPoints(): number {
  return PARAM_CODES.reduce((sum, code) => sum + maxPointsForCode(code), 0);
}
