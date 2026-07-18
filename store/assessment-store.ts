import { create } from 'zustand';
import type { ParamCode } from '../lib/ergonomics/parameters';
import type { ParamScore } from '../lib/ergonomics/scoring';
import type { Phase } from '../lib/workspace/phase';

export interface OperatorInfo {
  operatorId: string;
  operatorName: string;
  department: string;
  taskDesc: string;
}

export type SessionStatus = 'idle' | 'running' | 'paused' | 'stopped';

interface AssessmentState {
  operator: OperatorInfo | null;
  status: SessionStatus;
  phase: Phase;
  liveScores: Partial<Record<ParamCode, ParamScore>>;
  startedAt: number | null;
  cameraError: string | null;

  setOperator: (operator: OperatorInfo) => void;
  setStatus: (status: SessionStatus) => void;
  setPhase: (phase: Phase) => void;
  updateLiveScore: (code: ParamCode, score: ParamScore) => void;
  setCameraError: (error: string | null) => void;
  reset: () => void;
}

export const useAssessmentStore = create<AssessmentState>()((set) => ({
  operator: null,
  status: 'idle',
  phase: 'idle',
  liveScores: {},
  startedAt: null,
  cameraError: null,

  setOperator: (operator) => set({ operator }),
  setStatus: (status) =>
    set((state) => ({
      status,
      startedAt: status === 'running' && state.startedAt === null ? Date.now() : state.startedAt,
    })),
  setPhase: (phase) => set({ phase }),
  updateLiveScore: (code, score) =>
    set((state) => ({ liveScores: { ...state.liveScores, [code]: score } })),
  setCameraError: (error) => set({ cameraError: error }),
  reset: () =>
    set({
      status: 'idle',
      phase: 'idle',
      liveScores: {},
      startedAt: null,
      cameraError: null,
    }),
}));
