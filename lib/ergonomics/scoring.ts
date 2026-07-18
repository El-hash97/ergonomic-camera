import type { ParamCode } from './parameters';
import { PARAM_CODES } from './parameters';
import { THRESHOLDS, type Band } from './thresholds';

export type RiskLevel = 'Optimal' | 'Light Risk' | 'Medium Risk' | 'High Risk' | 'Critical';

export interface ParamScore {
  code: ParamCode;
  value: number;
  category: Band['category'];
  risk: RiskLevel;
  points: number;
}

const PARAM_RISK_LEVELS: RiskLevel[] = ['Optimal', 'Light Risk', 'Medium Risk', 'High Risk', 'Critical'];

/** Level risiko untuk SATU parameter (poin 0-4) -- dipakai di scoreParam. */
export function riskLevelForParamPoints(points: 0 | 1 | 2 | 3 | 4): RiskLevel {
  return PARAM_RISK_LEVELS[points];
}

/**
 * Level risiko untuk TOTAL keseluruhan asesmen (jumlah 17 parameter),
 * berbasis PERSENTASE dari skor maksimal -- bukan angka poin absolut.
 * Memperbaiki bug lama: riskLevelForPoints() dulu dipakai untuk skala
 * kecil (satu parameter, 0-4) DAN skala besar (total, bisa puluhan)
 * dengan cutoff yang sama, membuat status keseluruhan nyaris selalu
 * "High Risk". Cutoff persentase (25/45/65/85%) adalah keputusan
 * penulis spec, dikonfirmasi user -- dokumen MME tidak mendefinisikan
 * klasifikasi skor total.
 */
export function riskLevelForTotal(totalScore: number, maxScore: number): RiskLevel {
  const pct = maxScore > 0 ? totalScore / maxScore : 0;
  if (pct < 0.25) return 'Optimal';
  if (pct < 0.45) return 'Light Risk';
  if (pct < 0.65) return 'Medium Risk';
  if (pct < 0.85) return 'High Risk';
  return 'Critical';
}

export function scoreParam(code: ParamCode, value: number): ParamScore {
  const { bands } = THRESHOLDS[code];
  const band = bands.find((b) => value >= b.min && value < b.max) ?? bands[bands.length - 1];
  return { code, value, category: band.category, risk: riskLevelForParamPoints(band.points), points: band.points };
}

export function maxPointsForCode(code: ParamCode): number {
  const bands = THRESHOLDS[code].bands;
  return Math.max(...bands.map((b) => b.points));
}

export function maxPoints(): number {
  return PARAM_CODES.reduce((sum, code) => sum + maxPointsForCode(code), 0);
}
