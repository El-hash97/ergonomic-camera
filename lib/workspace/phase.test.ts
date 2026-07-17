import { describe, it, expect } from 'vitest';
import { phaseForZone, PhaseTracker } from './phase';

describe('phaseForZone', () => {
  it('memetakan zona ke fase', () => {
    expect(phaseForZone('part_bin')).toBe('picking_part');
    expect(phaseForZone('assembly')).toBe('assembling');
    expect(phaseForZone('tool')).toBe('picking_tool');
    expect(phaseForZone(null)).toBe('idle');
  });
});

describe('PhaseTracker histeresis', () => {
  it('tidak berpindah fase sebelum bertahan 3 frame', () => {
    const t = new PhaseTracker(3);
    expect(t.update('part_bin')).toBe('idle'); // frame 1
    expect(t.update('part_bin')).toBe('idle'); // frame 2
    expect(t.update('part_bin')).toBe('picking_part'); // frame 3 → pindah
  });

  it('mereset hitungan bila zona berkedip', () => {
    const t = new PhaseTracker(3);
    t.update('part_bin');
    t.update('part_bin');
    expect(t.update(null)).toBe('idle');       // kedip → reset
    expect(t.update('part_bin')).toBe('idle');  // mulai hitung ulang
    expect(t.update('part_bin')).toBe('idle');
    expect(t.update('part_bin')).toBe('picking_part');
  });

  it('memperlakukan holdFrames non-positif sebagai 1 (tidak mematikan histeresis)', () => {
    const t = new PhaseTracker(0);
    expect(t.holdFrames).toBe(1);
    expect(t.update('part_bin')).toBe('picking_part');
  });
});
