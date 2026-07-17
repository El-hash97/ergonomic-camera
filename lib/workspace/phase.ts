import type { ZoneKind } from './zones';

export type Phase = 'idle' | 'picking_part' | 'assembling' | 'picking_tool';

export function phaseForZone(zone: ZoneKind | null): Phase {
  switch (zone) {
    case 'part_bin': return 'picking_part';
    case 'assembly': return 'assembling';
    case 'tool': return 'picking_tool';
    default: return 'idle';
  }
}

/**
 * Melacak fase kerja dengan histeresis: fase kandidat harus bertahan
 * `holdFrames` frame berturut-turut sebelum menjadi fase aktif. Mencegah
 * fase berkedip di batas zona.
 */
export class PhaseTracker {
  readonly holdFrames: number;
  private current: Phase = 'idle';
  private candidate: Phase = 'idle';
  private streak = 0;

  constructor(holdFrames = 3) {
    this.holdFrames = Math.max(1, holdFrames);
  }

  update(zone: ZoneKind | null): Phase {
    const observed = phaseForZone(zone);
    if (observed === this.candidate) {
      this.streak += 1;
    } else {
      this.candidate = observed;
      this.streak = 1;
    }
    if (this.candidate !== this.current && this.streak >= this.holdFrames) {
      this.current = this.candidate;
    }
    return this.current;
  }
}
