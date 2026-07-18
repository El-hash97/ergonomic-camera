import { describe, it, expect } from 'vitest';
import { generateRecommendations } from './recommendations';
import type { ParamScore } from './scoring';

function score(code: ParamScore['code'], points: number): ParamScore {
  return { code, value: 0, category: 'A', risk: 'Optimal', points };
}

describe('generateRecommendations', () => {
  it('mengembalikan pesan positif saat tidak ada parameter berisiko', () => {
    const result = generateRecommendations([score('H1', 0), score('H2', 0)]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatch(/optimal/i);
  });

  it('mengurutkan dari poin tertinggi dan membatasi maksimal 5', () => {
    const results: ParamScore[] = [
      score('H1', 1), score('H2', 3), score('H4', 2), score('H5', 2), score('H6', 1),
      score('H7', 1), score('H8', 0),
    ];
    const recs = generateRecommendations(results);
    expect(recs).toHaveLength(5);
    expect(recs[0]).toContain('H2');
  });

  it('setiap baris menyertakan kode dan nama parameter', () => {
    const recs = generateRecommendations([score('B2', 2)]);
    expect(recs[0]).toContain('B2');
    expect(recs[0]).toContain('Pembungkukan Badan');
  });
});
