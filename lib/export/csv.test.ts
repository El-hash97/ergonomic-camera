import { describe, it, expect } from 'vitest';
import { assessmentToCsv } from './csv';
import type { StoredAssessment } from '../db/schema';

function sample(): StoredAssessment {
  return {
    operatorId: 'OP1', operatorName: 'Budi, Santoso', department: 'Assembly',
    taskDesc: '', timestamp: '2026-07-18T10:00:00.000Z', durationSeconds: 300,
    totalScore: 5, maxScore: 43, riskLevel: 'Warning', unverified: true,
    calibration: { pxPerCm: 10 }, zones: [],
    params: [{ code: 'H1', value: 45.2, category: 'A', risk: 'Optimal', points: 0 }],
    recommendations: [],
  };
}

describe('assessmentToCsv', () => {
  it('menyertakan baris metadata dan header tabel parameter', () => {
    const csv = assessmentToCsv(sample());
    expect(csv).toContain('OP1');
    expect(csv).toContain('Kode,Nama,Nilai,Satuan,Kategori,Poin,Risiko');
  });

  it('membungkus field yang mengandung koma dengan tanda kutip', () => {
    const csv = assessmentToCsv(sample());
    expect(csv).toContain('"Budi, Santoso"');
  });

  it('menyertakan satu baris per parameter dengan nama dan satuan dari PARAMETERS', () => {
    const csv = assessmentToCsv(sample());
    expect(csv).toContain('H1,Jarak Pengambilan Benda Kerja,45.2,cm,A,0,Optimal');
  });
});
