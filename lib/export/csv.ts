import type { StoredAssessment } from '../db/schema';
import { PARAMETERS } from '../ergonomics/parameters';

function escapeCsvField(value: string | number | boolean): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function csvRow(fields: (string | number | boolean)[]): string {
  return fields.map(escapeCsvField).join(',');
}

/**
 * Mengubah satu StoredAssessment menjadi string CSV: baris metadata,
 * baris kosong, lalu tabel 17 parameter. Murni -- tidak menyentuh
 * Blob/download browser (itu tugas pemanggil, lihat lib/export/download.ts).
 */
export function assessmentToCsv(a: StoredAssessment): string {
  const lines: string[] = [];

  lines.push(csvRow([
    'Operator ID', 'Nama Operator', 'Departemen', 'Waktu', 'Durasi (detik)',
    'Skor Total', 'Skor Maksimum', 'Level Risiko', 'Belum Tervalidasi',
  ]));
  lines.push(csvRow([
    a.operatorId, a.operatorName, a.department, a.timestamp, a.durationSeconds,
    a.totalScore, a.maxScore, a.riskLevel, a.unverified,
  ]));
  lines.push('');
  lines.push(csvRow(['Kode', 'Nama', 'Nilai', 'Satuan', 'Kategori', 'Poin', 'Risiko']));
  for (const p of a.params) {
    const meta = PARAMETERS[p.code];
    lines.push(csvRow([p.code, meta.name, p.value, meta.unit, p.category, p.points, p.risk]));
  }

  return lines.join('\n');
}
