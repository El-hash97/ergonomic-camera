import { describe, it, expect } from 'vitest';
import { PARAMETERS, PARAM_CODES } from './parameters';

describe('PARAMETERS', () => {
  it('memuat tepat 17 parameter', () => {
    expect(PARAM_CODES).toHaveLength(17);
  });

  it('menandai 13 computed dan 4 manual', () => {
    const computed = PARAM_CODES.filter((c) => PARAMETERS[c].source === 'computed');
    const manual = PARAM_CODES.filter((c) => PARAMETERS[c].source === 'manual');
    expect(computed).toHaveLength(13);
    expect(manual.sort()).toEqual(['E1', 'E2', 'H3', 'H9']);
  });

  it('setiap meta punya name, unit, type', () => {
    for (const code of PARAM_CODES) {
      const m = PARAMETERS[code];
      expect(m.name.length).toBeGreaterThan(0);
      expect(m.unit.length).toBeGreaterThan(0);
      expect(m.type).toBeTruthy();
    }
  });
});
