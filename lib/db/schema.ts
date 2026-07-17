import type { ParamScore } from '../ergonomics/scoring';
import type { Zone } from '../workspace/zones';
import type { Calibration } from '../workspace/calibration';

export interface StoredAssessment {
  id?: number;
  operatorId: string;
  operatorName: string;
  department: string;
  taskDesc: string;
  timestamp: string;
  durationSeconds: number;
  totalScore: number;
  maxScore: number;
  riskLevel: string;
  unverified: boolean;
  calibration: Calibration;
  zones: Zone[];
  params: ParamScore[];
  recommendations: string[];
}
