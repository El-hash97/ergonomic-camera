import { describe, it, expect, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import {
  db, saveAssessment, getAllAssessments, getAssessment,
  clearAssessments, countAssessments, type StoredAssessment,
} from './repository';

function sample(operatorId: string): StoredAssessment {
  return {
    operatorId, operatorName: 'Budi', department: 'Assembly', taskDesc: '',
    timestamp: new Date().toISOString(), durationSeconds: 60,
    totalScore: 4, maxScore: 39, riskLevel: 'Warning', unverified: true,
    calibration: { pxPerCm: 10 }, zones: [], params: [], recommendations: [],
  };
}

describe('repository', () => {
  beforeEach(async () => { await clearAssessments(); });

  it('menyimpan dan membaca kembali', async () => {
    const id = await saveAssessment(sample('OP001'));
    const got = await getAssessment(id);
    expect(got?.operatorId).toBe('OP001');
  });

  it('menghitung jumlah record', async () => {
    await saveAssessment(sample('OP001'));
    await saveAssessment(sample('OP002'));
    expect(await countAssessments()).toBe(2);
  });

  it('mengembalikan terbaru dulu', async () => {
    await saveAssessment(sample('OP001'));
    await new Promise((r) => setTimeout(r, 5));
    await saveAssessment(sample('OP002'));
    const all = await getAllAssessments();
    expect(all[0].operatorId).toBe('OP002');
  });

  it('mengosongkan semua', async () => {
    await saveAssessment(sample('OP001'));
    await clearAssessments();
    expect(await countAssessments()).toBe(0);
  });
});
