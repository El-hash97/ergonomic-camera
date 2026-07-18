import type { ParamScore } from './scoring';
import { maxPointsForCode } from './scoring';
import type { ParamCode } from './parameters';

export interface RadarPoint {
  code: ParamCode;
  percent: number;
}

/**
 * Mengubah ParamScore[] jadi titik radar 0-100, dinormalisasi per-kode
 * terhadap maxPointsForCode masing-masing -- bukan skala seragam seperti
 * app.js lama (points*25), yang salah karena skala poin tiap parameter
 * berbeda (lihat spec desain Rencana 3).
 */
export function toRadarPoints(results: ParamScore[]): RadarPoint[] {
  return results.map((r) => {
    const max = maxPointsForCode(r.code);
    const percent = max === 0 ? 100 : Math.max(0, 100 - (r.points / max) * 100);
    return { code: r.code, percent };
  });
}
