import type { Zone } from '../workspace/zones';
import type { Calibration } from '../workspace/calibration';

export interface WorkspaceConfig {
  id?: number;
  calibration: Calibration;
  zones: Zone[];
  updatedAt: string;
}
