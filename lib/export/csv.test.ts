import { describe, it, expect } from 'vitest';
import { assessmentToCsv } from './csv';
import type { StoredAssessment } from '../db/schema';

function sample(): StoredAssessment {
  return {
    operatorId: 'OP1', operatorName: 'Budi, Santoso', department: 'Assembly',
    taskDesc: '', timestamp: '2026-07-18T10:00:00.000Z', durationSeconds: 300,
    totalScore: 5, maxScore: 63, riskLevel: 'Light Risk',
    calibration: { pxPerCm: 10 }, zones: [],
    params: [
      { code: 'H1', value: 45.2, category: 'A', risk: 'Optimal', points: 0 },
      { code: 'E1', value: 0, category: 'A', risk: 'Optimal', points: 0 },
    ],
    recommendations: [],
  };
}

describe('assessmentToCsv', () => {
  it('menyertakan baris metadata dan header tabel parameter dengan kolom Tervalidasi', () => {
    const csv = assessmentToCsv(sample());
    expect(csv).toContain('OP1');
    expect(csv).toContain('Kode,Nama,Nilai,Satuan,Kategori,Poin,Risiko,Tervalidasi');
  });

  it('membungkus field yang mengandung koma dengan tanda kutip', () => {
    const csv = assessmentToCsv(sample());
    expect(csv).toContain('"Budi, Santoso"');
  });

  it('menandai parameter tervalidasi (H1) dengan "Ya" dan yang belum (E1) dengan "Tidak"', () => {
    const csv = assessmentToCsv(sample());
    expect(csv).toContain('H1,Jarak Pengambilan Benda Kerja,45.2,cm,A,0,Optimal,Ya');
    expect(csv).toContain('E1,Gerakan Mencari Benda,0,boolean,A,0,Optimal,Tidak');
  });

  it('menyertakan baris ringkasan jumlah parameter tervalidasi', () => {
    const csv = assessmentToCsv(sample());
    expect(csv).toContain('1 dari 2 parameter tervalidasi terhadap standar MME');
  });
});
