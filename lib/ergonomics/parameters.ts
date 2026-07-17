export type ParamCode =
  | 'H1' | 'H2' | 'H3' | 'H4' | 'H5' | 'H6' | 'H7' | 'H8' | 'H9'
  | 'B1' | 'B2'
  | 'F1' | 'F2' | 'F3' | 'F4'
  | 'E1' | 'E2';

export type ParamSource = 'computed' | 'manual';

export type ParamType =
  | 'distance' | 'height' | 'angle' | 'count' | 'boolean' | 'category';

export interface ParamMeta {
  code: ParamCode;
  name: string;
  unit: string;
  type: ParamType;
  source: ParamSource;
}

export const PARAMETERS: Record<ParamCode, ParamMeta> = {
  H1: { code: 'H1', name: 'Jarak Pengambilan Benda Kerja', unit: 'cm', type: 'distance', source: 'computed' },
  H2: { code: 'H2', name: 'Ketinggian Pengambilan Benda', unit: 'cm', type: 'height', source: 'computed' },
  H3: { code: 'H3', name: 'Ketinggian Saat Menarik/Mendorong', unit: 'cm', type: 'height', source: 'manual' },
  H4: { code: 'H4', name: 'Jarak Berdiri Untuk Merakit', unit: 'cm', type: 'distance', source: 'computed' },
  H5: { code: 'H5', name: 'Ketinggian Perakitan Part', unit: 'cm', type: 'height', source: 'computed' },
  H6: { code: 'H6', name: 'Posisi Tool', unit: 'cm', type: 'distance', source: 'computed' },
  H7: { code: 'H7', name: 'Ketinggian Tool', unit: 'cm', type: 'height', source: 'computed' },
  H8: { code: 'H8', name: 'Jarak Tool Dalam Merakit', unit: 'cm', type: 'distance', source: 'computed' },
  H9: { code: 'H9', name: 'Pergantian Posisi Pegangan Tool', unit: 'times', type: 'count', source: 'manual' },
  B1: { code: 'B1', name: 'Rotasi Badan', unit: 'degree', type: 'angle', source: 'computed' },
  B2: { code: 'B2', name: 'Pembungkukan Badan', unit: 'degree', type: 'angle', source: 'computed' },
  F1: { code: 'F1', name: 'Langkah Saat Ambil Benda', unit: 'steps', type: 'count', source: 'computed' },
  F2: { code: 'F2', name: 'Arah Ambil Benda (Rotasi)', unit: 'degree', type: 'angle', source: 'computed' },
  F3: { code: 'F3', name: 'Langkah Saat Ambil Tool', unit: 'steps', type: 'count', source: 'computed' },
  F4: { code: 'F4', name: 'Arah Ambil Tool (Rotasi)', unit: 'degree', type: 'angle', source: 'computed' },
  E1: { code: 'E1', name: 'Gerakan Mencari Benda', unit: 'boolean', type: 'boolean', source: 'manual' },
  E2: { code: 'E2', name: 'Gerakan Mata Memastikan', unit: 'category', type: 'category', source: 'manual' },
};

export const PARAM_CODES: ParamCode[] = [
  'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7', 'H8', 'H9',
  'B1', 'B2', 'F1', 'F2', 'F3', 'F4', 'E1', 'E2',
];
