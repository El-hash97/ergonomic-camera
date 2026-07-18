import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { StoredAssessment } from '../db/schema';
import { PARAMETERS } from '../ergonomics/parameters';

/**
 * Mengubah StoredAssessment jadi PDF (Blob): header teks + tabel 17
 * parameter + daftar rekomendasi. Tidak menyertakan gambar radar chart
 * (keputusan spec Rencana 3 -- menghindari rasterisasi SVG).
 */
export function assessmentToPdf(a: StoredAssessment): Blob {
  const doc = new jsPDF();

  doc.setFontSize(16);
  doc.text('Laporan Asesmen Ergonomi', 14, 18);
  doc.setFontSize(10);
  doc.text(`Operator: ${a.operatorName} (${a.operatorId})`, 14, 28);
  doc.text(`Departemen: ${a.department}`, 14, 34);
  doc.text(`Waktu: ${new Date(a.timestamp).toLocaleString('id-ID')}`, 14, 40);
  doc.text(`Durasi: ${Math.floor(a.durationSeconds / 60)}m ${a.durationSeconds % 60}d`, 14, 46);
  doc.text(`Skor: ${a.totalScore} / ${a.maxScore} (${a.riskLevel})`, 14, 52);
  if (a.unverified) {
    doc.setTextColor(180, 83, 9);
    doc.text('BELUM TERVALIDASI - ambang & rumus belum dikonfirmasi terhadap dokumen standar', 14, 58);
    doc.setTextColor(0, 0, 0);
  }

  autoTable(doc, {
    startY: 65,
    head: [['Kode', 'Nama', 'Nilai', 'Satuan', 'Kategori', 'Poin', 'Risiko']],
    body: a.params.map((p) => [
      p.code, PARAMETERS[p.code].name, String(p.value), PARAMETERS[p.code].unit,
      p.category, String(p.points), p.risk,
    ]),
  });

  doc.addPage();
  doc.setFontSize(12);
  doc.text('Rekomendasi', 14, 18);
  doc.setFontSize(10);
  a.recommendations.forEach((rec, i) => {
    doc.text(`- ${rec}`, 14, 28 + i * 8, { maxWidth: 180 });
  });

  return doc.output('blob');
}
