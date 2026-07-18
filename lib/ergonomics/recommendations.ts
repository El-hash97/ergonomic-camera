import { PARAMETERS, type ParamCode } from './parameters';
import type { ParamScore } from './scoring';

const RECOMMENDATION_TEXT: Record<ParamCode, string> = {
  H1: 'Kurangi jarak jangkauan dengan memposisikan benda kerja lebih dekat ke operator.',
  H2: 'Sesuaikan ketinggian permukaan kerja ke rentang optimal untuk pengambilan benda.',
  H3: 'Pastikan operasi menarik/mendorong terjadi pada ketinggian yang ergonomis.',
  H4: 'Kurangi jarak berdiri ke area rakit.',
  H5: 'Posisikan part rakitan pada ketinggian yang lebih ergonomis.',
  H6: 'Tempatkan tool dalam jangkauan yang lebih dekat.',
  H7: 'Sesuaikan ketinggian penyimpanan tool.',
  H8: 'Minimalkan jarak tool-ke-benda-kerja saat merakit.',
  H9: 'Kurangi pergantian posisi pegangan tool dengan desain/penempatan tool yang lebih baik.',
  B1: 'Minimalkan rotasi badan dengan menata ulang tata letak kerja.',
  B2: 'Kurangi pembungkukan badan dengan menaikkan ketinggian permukaan kerja.',
  F1: 'Kurangi langkah untuk mengambil benda dengan penataan yang lebih baik.',
  F2: 'Minimalkan rotasi saat mengambil benda lewat tata letak area kerja.',
  F3: 'Kurangi langkah untuk mengambil tool dengan menempatkannya lebih dekat.',
  F4: 'Minimalkan rotasi saat menjangkau tool.',
  E1: 'Perbaiki visibilitas dan penataan benda untuk mengurangi pencarian.',
  E2: 'Tingkatkan konfirmasi visual dengan pencahayaan atau label yang lebih baik.',
};

/**
 * Menghasilkan daftar rekomendasi dari parameter dengan poin risiko
 * tertinggi (maksimum 5), diurutkan dari yang paling berisiko. Murni --
 * tidak menyentuh DOM/database.
 */
export function generateRecommendations(results: ParamScore[]): string[] {
  const topIssues = results
    .filter((r) => r.points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, 5);

  if (topIssues.length === 0) {
    return ['Sangat baik! Semua parameter berada dalam rentang optimal.'];
  }

  return topIssues.map(
    (issue) => `${issue.code} - ${PARAMETERS[issue.code].name}: ${RECOMMENDATION_TEXT[issue.code]}`,
  );
}
