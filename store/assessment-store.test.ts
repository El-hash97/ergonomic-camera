import { describe, it, expect, beforeEach } from 'vitest';
import { useAssessmentStore } from './assessment-store';

describe('assessment-store', () => {
  beforeEach(() => {
    useAssessmentStore.getState().reset();
    useAssessmentStore.setState({ operator: null });
  });

  it('menyimpan data operator', () => {
    useAssessmentStore.getState().setOperator({
      operatorId: 'OP1', operatorName: 'Budi', department: 'Assembly', taskDesc: '',
    });
    expect(useAssessmentStore.getState().operator?.operatorId).toBe('OP1');
  });

  it('mencatat startedAt hanya sekali saat status pertama kali running', () => {
    useAssessmentStore.getState().setStatus('running');
    const first = useAssessmentStore.getState().startedAt;
    expect(first).not.toBeNull();
    useAssessmentStore.getState().setStatus('paused');
    useAssessmentStore.getState().setStatus('running');
    expect(useAssessmentStore.getState().startedAt).toBe(first);
  });

  it('updateLiveScore memperbarui satu kode tanpa menghapus kode lain', () => {
    useAssessmentStore.getState().updateLiveScore('H1', { code: 'H1', value: 10, category: 'A', risk: 'Optimal', points: 0 });
    useAssessmentStore.getState().updateLiveScore('H2', { code: 'H2', value: 20, category: 'A', risk: 'Optimal', points: 0 });
    const scores = useAssessmentStore.getState().liveScores;
    expect(scores.H1?.value).toBe(10);
    expect(scores.H2?.value).toBe(20);
  });

  it('reset mengembalikan status/skor ke awal tanpa menghapus data operator', () => {
    useAssessmentStore.getState().setOperator({
      operatorId: 'OP1', operatorName: 'Budi', department: 'A', taskDesc: '',
    });
    useAssessmentStore.getState().setStatus('running');
    useAssessmentStore.getState().reset();
    expect(useAssessmentStore.getState().status).toBe('idle');
    expect(useAssessmentStore.getState().operator?.operatorId).toBe('OP1');
  });
});
