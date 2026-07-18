# Rencana 3: Hasil, Riwayat, Pengaturan, Ekspor — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menutup siklus asesmen — halaman hasil (`/results`), riwayat dengan filter (`/history`), pengaturan kamera (`/settings`), dan ekspor PDF/CSV sungguhan — melengkapi temuan #9–#12 dari spec induk.

**Architecture:** Logika murni (`recommendations.ts`, `csv.ts`, `radar-data.ts`, `settings-repo.ts`) tetap TDD seperti Rencana 1/2. `RadarChart.tsx` adalah SVG murni tanpa pustaka charting baru. `pdf.ts` memakai `jsPDF`+`jspdf-autotable` (npm). `/results` adalah satu halaman untuk dua jalur masuk (baru selesai atau dari riwayat), dibaca via query param `?id=` — **bukan** dynamic route segment `[id]`, karena `output: 'export'` (static export) tidak mendukung dynamic route yang param-nya tidak diketahui saat build.

**Tech Stack:** `jspdf` + `jspdf-autotable` (npm, terverifikasi via Context7), SVG murni untuk radar chart, `localStorage` untuk settings.

## Global Constraints

- TypeScript strict mode; tidak ada `Math.random()` di mana pun.
- `lib/ergonomics/recommendations.ts`, `lib/ergonomics/radar-data.ts`, `lib/export/csv.ts`, `lib/settings/settings-repo.ts` wajib murni/testable — pola yang sama seperti Rencana 1/2.
- `lib/export/pdf.ts`, `lib/export/download.ts`, `components/RadarChart.tsx`, dan seluruh halaman baru TIDAK di-TDD (menyentuh `Blob`/DOM/browser) — diverifikasi manual, dinyatakan eksplisit di tiap task.
- **`/results` menggunakan query param (`?id=`), BUKAN dynamic route segment `[id]`.** `output: 'export'` mewajibkan `generateStaticParams()` untuk setiap dynamic route, tapi ID asesmen dibuat runtime (auto-increment, tak terbatas) — tidak bisa didaftarkan saat build. Ini akan lolos `npm run dev` tapi gagal `npm run build`.
- **`useSearchParams()` WAJIB dibungkus `<Suspense>`.** Next.js App Router mewajibkan ini untuk halaman client component yang statis — tanpanya, `npm run dev` tetap jalan normal tapi `npm run build` gagal. Ini kelas bug yang sama seperti insiden `tsconfig.json` dan `@mediapipe/pose` di rencana sebelumnya: tidak terlihat sampai build sungguhan dijalankan.
- **Task yang menyentuh halaman baru atau route WAJIB menjalankan `npm run build` (bukan cuma `npm run dev`) sebagai bagian verifikasi manual**, khusus untuk menangkap kelas bug static-export di atas sebelum lolos ke task berikutnya.
- Semua fungsi/tipe dari Rencana 1 & 2 dipakai apa adanya — tidak ada bentuk data baru untuk konsep yang sudah punya tipe (`ParamScore`, `StoredAssessment`, `RiskLevel`, dst.).
- Path alias `@/*` → root proyek.
- `git diff --exit-code -- tsconfig.json` (guard dari Rencana 2, Task 1) tetap berlaku — verifikasi `git status`/`git diff tsconfig.json` sendiri sebelum tiap commit di task manapun yang menjalankan `npm run dev`/`build`.
- Kode & komentar berbahasa Indonesia; identifier TypeScript berbahasa Inggris.

---

### Task 1: `lib/ergonomics/recommendations.ts` — rekomendasi murni

**Files:**
- Create: `lib/ergonomics/recommendations.ts`
- Test: `lib/ergonomics/recommendations.test.ts`

**Interfaces:**
- Consumes: `PARAMETERS`, `ParamCode` dari `./parameters`; `ParamScore` dari `./scoring`.
- Produces: `function generateRecommendations(results: ParamScore[]): string[]`

- [ ] **Step 1: Tulis test**

`lib/ergonomics/recommendations.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { generateRecommendations } from './recommendations';
import type { ParamScore } from './scoring';

function score(code: ParamScore['code'], points: number): ParamScore {
  return { code, value: 0, category: 'A', risk: 'Optimal', points };
}

describe('generateRecommendations', () => {
  it('mengembalikan pesan positif saat tidak ada parameter berisiko', () => {
    const result = generateRecommendations([score('H1', 0), score('H2', 0)]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatch(/optimal/i);
  });

  it('mengurutkan dari poin tertinggi dan membatasi maksimal 5', () => {
    const results: ParamScore[] = [
      score('H1', 1), score('H2', 3), score('H4', 2), score('H5', 2), score('H6', 1),
      score('H7', 1), score('H8', 0),
    ];
    const recs = generateRecommendations(results);
    expect(recs).toHaveLength(5);
    expect(recs[0]).toContain('H2');
  });

  it('setiap baris menyertakan kode dan nama parameter', () => {
    const recs = generateRecommendations([score('B2', 2)]);
    expect(recs[0]).toContain('B2');
    expect(recs[0]).toContain('Pembungkukan Badan');
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npm test -- recommendations`
Expected: FAIL — modul belum ada.

- [ ] **Step 3: Implementasi**

`lib/ergonomics/recommendations.ts`:
```ts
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
```

- [ ] **Step 4: Jalankan test, pastikan lolos**

Run: `npm test -- recommendations`
Expected: PASS, 3 test.

- [ ] **Step 5: Commit**

```bash
git add lib/ergonomics/recommendations.ts lib/ergonomics/recommendations.test.ts
git commit -m "feat: rekomendasi murni dari top-5 parameter berisiko"
```

---

### Task 2: `lib/export/csv.ts` — CSV murni

**Files:**
- Create: `lib/export/csv.ts`
- Test: `lib/export/csv.test.ts`

**Interfaces:**
- Consumes: `StoredAssessment` dari `../db/schema`; `PARAMETERS` dari `../ergonomics/parameters`.
- Produces: `function assessmentToCsv(a: StoredAssessment): string`

- [ ] **Step 1: Tulis test**

`lib/export/csv.test.ts`:
```ts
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
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npm test -- csv`
Expected: FAIL — modul belum ada.

- [ ] **Step 3: Implementasi**

`lib/export/csv.ts`:
```ts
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
```

- [ ] **Step 4: Jalankan test, pastikan lolos**

Run: `npm test -- csv`
Expected: PASS, 3 test.

- [ ] **Step 5: Commit**

```bash
git add lib/export/csv.ts lib/export/csv.test.ts
git commit -m "feat: ekspor CSV murni dari StoredAssessment"
```

---

### Task 3: `lib/settings/settings-repo.ts` — localStorage

**Files:**
- Create: `lib/settings/settings-repo.ts`
- Test: `lib/settings/settings-repo.test.ts`

**Interfaces:**
- Consumes: —
- Produces:
  - `interface AppSettings { mirror: boolean; resolution: '1280x720' | '1920x1080' }`
  - `const DEFAULT_SETTINGS: AppSettings`
  - `function getSettings(): AppSettings`
  - `function saveSettings(settings: AppSettings): void`
  - `function resolutionDimensions(resolution: AppSettings['resolution']): { width: number; height: number }`

- [ ] **Step 1: Tulis test**

`lib/settings/settings-repo.test.ts`:
```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { getSettings, saveSettings, resolutionDimensions, DEFAULT_SETTINGS } from './settings-repo';

describe('settings-repo', () => {
  beforeEach(() => { window.localStorage.clear(); });

  it('mengembalikan default saat belum ada yang tersimpan', () => {
    expect(getSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('menyimpan dan membaca kembali setting', () => {
    saveSettings({ mirror: true, resolution: '1920x1080' });
    expect(getSettings()).toEqual({ mirror: true, resolution: '1920x1080' });
  });

  it('mengembalikan default saat data tersimpan rusak', () => {
    window.localStorage.setItem('ergonomi_app_settings', 'bukan json valid');
    expect(getSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('resolutionDimensions memecah string resolusi jadi width/height', () => {
    expect(resolutionDimensions('1280x720')).toEqual({ width: 1280, height: 720 });
    expect(resolutionDimensions('1920x1080')).toEqual({ width: 1920, height: 1080 });
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npm test -- settings-repo`
Expected: FAIL — modul belum ada.

- [ ] **Step 3: Implementasi**

`lib/settings/settings-repo.ts`:
```ts
export interface AppSettings {
  mirror: boolean;
  resolution: '1280x720' | '1920x1080';
}

export const DEFAULT_SETTINGS: AppSettings = { mirror: false, resolution: '1280x720' };

const STORAGE_KEY = 'ergonomi_app_settings';

/**
 * Membaca setting dari localStorage. Mengembalikan default jika belum ada,
 * rusak, atau dipanggil di lingkungan tanpa `window` (mis. SSG saat build).
 */
export function getSettings(): AppSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      mirror: typeof parsed.mirror === 'boolean' ? parsed.mirror : DEFAULT_SETTINGS.mirror,
      resolution: parsed.resolution === '1920x1080' ? '1920x1080' : DEFAULT_SETTINGS.resolution,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

/** Memecah "1280x720" menjadi { width, height } untuk getUserMedia constraints. */
export function resolutionDimensions(resolution: AppSettings['resolution']): { width: number; height: number } {
  const [width, height] = resolution.split('x').map(Number);
  return { width, height };
}
```

- [ ] **Step 4: Jalankan test, pastikan lolos**

Run: `npm test -- settings-repo`
Expected: PASS, 4 test.

- [ ] **Step 5: Commit**

```bash
git add lib/settings/settings-repo.ts lib/settings/settings-repo.test.ts
git commit -m "feat: settings-repo - mirror+resolusi di localStorage"
```

---

### Task 4: `maxPointsForCode` + `lib/ergonomics/radar-data.ts`

**Files:**
- Modify: `lib/ergonomics/scoring.ts` (seluruh file — lihat isi lengkap Step 3)
- Modify: `lib/ergonomics/scoring.test.ts` (tambah test baru — lihat Step 1)
- Create: `lib/ergonomics/radar-data.ts`
- Test: `lib/ergonomics/radar-data.test.ts`

**Interfaces:**
- Consumes: `ParamCode`, `PARAM_CODES` dari `./parameters`; `THRESHOLDS` dari `./thresholds`; `ParamScore` dari `./scoring`.
- Produces:
  - `function maxPointsForCode(code: ParamCode): number` (baru, di `scoring.ts`)
  - `interface RadarPoint { code: ParamCode; percent: number }`
  - `function toRadarPoints(results: ParamScore[]): RadarPoint[]`

**Catatan:** app.js lama menormalisasi radar chart dengan `100 - points*25`
seragam untuk semua parameter — ini salah karena skala poin maksimum tiap
parameter berbeda (band H bisa sampai 3 poin, band B/F/E sampai 2 poin).
Task ini memperbaikinya dengan normalisasi per-kode.

- [ ] **Step 1: Tambahkan test baru ke `scoring.test.ts`**

Tambahkan import `maxPointsForCode` dan `PARAM_CODES` ke baris import yang
sudah ada di `lib/ergonomics/scoring.test.ts`, lalu tambahkan `describe`
block baru di akhir file:
```ts
import { describe, it, expect } from 'vitest';
import { scoreParam, maxPoints, maxPointsForCode, riskLevelForPoints } from './scoring';
import { PARAM_CODES } from './parameters';

// ... describe blocks yang sudah ada tetap ...

describe('maxPointsForCode', () => {
  it('mengembalikan poin band tertinggi untuk satu kode', () => {
    expect(maxPointsForCode('H2')).toBe(3);
    expect(maxPointsForCode('B1')).toBe(2);
  });

  it('maxPoints() adalah jumlah maxPointsForCode semua kode', () => {
    const sum = PARAM_CODES.reduce((s, c) => s + maxPointsForCode(c), 0);
    expect(maxPoints()).toBe(sum);
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npm test -- scoring`
Expected: FAIL — `maxPointsForCode` belum ada.

- [ ] **Step 3: Implementasi — modifikasi `scoring.ts`**

`lib/ergonomics/scoring.ts` (isi lengkap file — menggantikan yang lama):
```ts
import type { ParamCode } from './parameters';
import { PARAM_CODES } from './parameters';
import { THRESHOLDS, type Band } from './thresholds';

export type RiskLevel = 'Optimal' | 'Light Risk' | 'Medium Risk' | 'High Risk';

export interface ParamScore {
  code: ParamCode;
  value: number;
  category: Band['category'];
  risk: RiskLevel;
  points: number;
}

export function riskLevelForPoints(points: number): RiskLevel {
  if (points <= 0) return 'Optimal';
  if (points === 1) return 'Light Risk';
  if (points === 2) return 'Medium Risk';
  return 'High Risk';
}

export function scoreParam(code: ParamCode, value: number): ParamScore {
  const { bands } = THRESHOLDS[code];
  // Band pertama yang max-nya belum terlampaui (value < max).
  const band = bands.find((b) => value < b.max) ?? bands[bands.length - 1];
  return {
    code,
    value,
    category: band.category,
    risk: riskLevelForPoints(band.points),
    points: band.points,
  };
}

/** Poin maksimum satu kode parameter (band tertinggi di THRESHOLDS). */
export function maxPointsForCode(code: ParamCode): number {
  const bands = THRESHOLDS[code].bands;
  return Math.max(...bands.map((b) => b.points));
}

export function maxPoints(): number {
  return PARAM_CODES.reduce((sum, code) => sum + maxPointsForCode(code), 0);
}
```

- [ ] **Step 4: Jalankan `scoring.test.ts`, pastikan lolos**

Run: `npm test -- scoring`
Expected: PASS, 8 test (6 lama + 2 baru).

- [ ] **Step 5: Tulis test untuk `radar-data.ts`**

`lib/ergonomics/radar-data.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { toRadarPoints } from './radar-data';
import type { ParamScore } from './scoring';

function score(code: ParamScore['code'], points: number): ParamScore {
  return { code, value: 0, category: 'A', risk: 'Optimal', points };
}

describe('toRadarPoints', () => {
  it('poin 0 menghasilkan persentase 100', () => {
    expect(toRadarPoints([score('H1', 0)])[0].percent).toBe(100);
  });

  it('poin maksimum menghasilkan persentase 0', () => {
    expect(toRadarPoints([score('H2', 3)])[0].percent).toBe(0);
  });

  it('menormalisasi per-kode, bukan skala seragam', () => {
    const [b1, h2] = toRadarPoints([score('B1', 1), score('H2', 1)]);
    expect(b1.percent).toBeCloseTo(50, 1);
    expect(h2.percent).toBeCloseTo(66.67, 1);
  });
});
```

- [ ] **Step 6: Jalankan test, pastikan gagal**

Run: `npm test -- radar-data`
Expected: FAIL — modul belum ada.

- [ ] **Step 7: Implementasi `radar-data.ts`**

`lib/ergonomics/radar-data.ts`:
```ts
import type { ParamScore } from './scoring';
import { maxPointsForCode } from './scoring';
import type { ParamCode } from './parameters';

export interface RadarPoint {
  code: ParamCode;
  percent: number;
}

/**
 * Mengubah ParamScore[] jadi titik radar 0-100, dinormalisasi per-kode
 * terhadap maxPointsForCode masing-masing -- bukan skala seragam seperti
 * app.js lama (points*25), yang salah karena skala poin tiap parameter
 * berbeda (lihat spec desain Rencana 3).
 */
export function toRadarPoints(results: ParamScore[]): RadarPoint[] {
  return results.map((r) => {
    const max = maxPointsForCode(r.code);
    const percent = max === 0 ? 100 : Math.max(0, 100 - (r.points / max) * 100);
    return { code: r.code, percent };
  });
}
```

- [ ] **Step 8: Jalankan test, pastikan lolos**

Run: `npm test -- radar-data`
Expected: PASS, 3 test.

- [ ] **Step 9: Jalankan seluruh suite**

Run: `npm test`
Expected: semua test PASS (termasuk `scoring.test.ts` yang dimodifikasi).

- [ ] **Step 10: Commit**

```bash
git add lib/ergonomics/scoring.ts lib/ergonomics/scoring.test.ts lib/ergonomics/radar-data.ts lib/ergonomics/radar-data.test.ts
git commit -m "feat: maxPointsForCode + normalisasi radar per-parameter (fix bug app lama)"
```

---

### Task 5: `components/RadarChart.tsx` — SVG murni

**Files:**
- Create: `components/RadarChart.tsx`

**Interfaces:**
- Consumes: `RadarPoint` dari `@/lib/ergonomics/radar-data`.
- Produces: `function RadarChart(props: { points: RadarPoint[]; size?: number }): JSX.Element`

**Catatan verifikasi:** komponen presentasional, tidak di-TDD. Diverifikasi
visual saat halaman `/results` dibangun (Task 7).

- [ ] **Step 1: Implementasi**

`components/RadarChart.tsx`:
```tsx
import type { RadarPoint } from '@/lib/ergonomics/radar-data';

interface RadarChartProps {
  points: RadarPoint[];
  size?: number;
}

/**
 * Radar chart SVG murni, satu sumbu per parameter. Tanpa pustaka charting
 * eksternal (keputusan spec Rencana 3 -- menghindari risiko dependensi
 * pihak ketiga seperti insiden @mediapipe/pose).
 */
export function RadarChart({ points, size = 400 }: RadarChartProps) {
  const center = size / 2;
  const maxRadius = size / 2 - 40;
  const n = points.length;

  function axisPoint(index: number, radiusFraction: number): { x: number; y: number } {
    const angle = (2 * Math.PI * index) / n - Math.PI / 2;
    const radius = maxRadius * radiusFraction;
    return { x: center + radius * Math.cos(angle), y: center + radius * Math.sin(angle) };
  }

  const dataPolygon = points
    .map((p, i) => {
      const { x, y } = axisPoint(i, p.percent / 100);
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-auto">
      {[0.25, 0.5, 0.75, 1].map((frac) => (
        <polygon
          key={frac}
          points={points.map((_, i) => { const { x, y } = axisPoint(i, frac); return `${x},${y}`; }).join(' ')}
          fill="none"
          stroke="#334155"
          strokeWidth={1}
        />
      ))}
      {points.map((p, i) => {
        const { x, y } = axisPoint(i, 1);
        return <line key={p.code} x1={center} y1={center} x2={x} y2={y} stroke="#334155" strokeWidth={1} />;
      })}
      <polygon points={dataPolygon} fill="rgba(37,99,235,0.3)" stroke="#2563eb" strokeWidth={2} />
      {points.map((p, i) => {
        const { x, y } = axisPoint(i, 1.15);
        return (
          <text key={p.code} x={x} y={y} fill="#cbd5e1" fontSize={11} textAnchor="middle" dominantBaseline="middle">
            {p.code}
          </text>
        );
      })}
    </svg>
  );
}
```

- [ ] **Step 2: Verifikasi type-check**

Run: `npx tsc --noEmit`
Expected: tidak ada error.

- [ ] **Step 3: Commit**

```bash
git add components/RadarChart.tsx
git commit -m "feat: RadarChart - SVG murni 17 sumbu, tanpa dependensi baru"
```

---

### Task 6: `lib/export/download.ts` + `lib/export/pdf.ts`

**Files:**
- Create: `lib/export/download.ts`, `lib/export/pdf.ts`
- Modify: `package.json` (dependencies baru)

**Interfaces:**
- Consumes: `StoredAssessment` dari `../db/schema`; `PARAMETERS` dari `../ergonomics/parameters`.
- Produces:
  - `function downloadBlob(blob: Blob, filename: string): void`
  - `function assessmentToPdf(a: StoredAssessment): Blob`

**Catatan verifikasi:** kedua file menyentuh `Blob`/DOM, tidak di-TDD.
Diverifikasi manual saat halaman `/results` dibangun (Task 7): unduh PDF
sungguhan, buka, cek isinya.

- [ ] **Step 1: Pasang dependensi**

Run: `npm install jspdf jspdf-autotable`
Expected: selesai tanpa error; dua paket baru masuk `dependencies` di `package.json`.

- [ ] **Step 2: Implementasi `download.ts`**

`lib/export/download.ts`:
```ts
/** Memicu unduhan file di browser dari sebuah Blob. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
```

- [ ] **Step 3: Implementasi `pdf.ts`**

`lib/export/pdf.ts`:
```ts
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
```

- [ ] **Step 4: Verifikasi type-check**

Run: `npx tsc --noEmit`
Expected: tidak ada error.

- [ ] **Step 5: Commit**

```bash
git add lib/export/download.ts lib/export/pdf.ts package.json package-lock.json
git commit -m "feat: ekspor PDF (jsPDF+autotable) + helper download Blob"
```

---

### Task 7: Halaman `/results` (query param `?id=`)

**Files:**
- Create: `app/results/page.tsx`

**Interfaces:**
- Consumes: `getAssessment` dari `@/lib/db/repository`; `StoredAssessment` dari `@/lib/db/schema`; `PARAMETERS` dari `@/lib/ergonomics/parameters`; `toRadarPoints` dari `@/lib/ergonomics/radar-data`; `RadarChart` dari `@/components/RadarChart`; `assessmentToCsv` dari `@/lib/export/csv`; `assessmentToPdf` dari `@/lib/export/pdf`; `downloadBlob` dari `@/lib/export/download`.
- Produces: halaman React di rute `/results`, dibaca lewat `?id=`.

**Catatan verifikasi:** TIDAK di-TDD. **WAJIB dijalankan lewat `npm run build`
(bukan cuma `npm run dev`)** — ini task pertama yang memakai
`useSearchParams()`, dan kesalahan boundary `<Suspense>` hanya muncul saat
build (lihat Global Constraints).

- [ ] **Step 1: Implementasi**

`app/results/page.tsx`:
```tsx
'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { getAssessment } from '@/lib/db/repository';
import type { StoredAssessment } from '@/lib/db/schema';
import { PARAMETERS } from '@/lib/ergonomics/parameters';
import { toRadarPoints } from '@/lib/ergonomics/radar-data';
import { RadarChart } from '@/components/RadarChart';
import { assessmentToCsv } from '@/lib/export/csv';
import { assessmentToPdf } from '@/lib/export/pdf';
import { downloadBlob } from '@/lib/export/download';

const RISK_STYLE: Record<string, { color: string; icon: string }> = {
  Optimal: { color: '#10b981', icon: '✓' },
  'Light Risk': { color: '#f59e0b', icon: '!' },
  'Medium Risk': { color: '#f97316', icon: '!!' },
  'High Risk': { color: '#ef4444', icon: '✕' },
};

function ResultsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const id = searchParams.get('id');
  const [assessment, setAssessment] = useState<StoredAssessment | null | undefined>(undefined);

  useEffect(() => {
    if (!id) {
      setAssessment(null);
      return;
    }
    getAssessment(Number(id)).then((a) => setAssessment(a ?? null));
  }, [id]);

  if (assessment === undefined) {
    return <main className="min-h-screen bg-slate-900 text-white p-6">Memuat...</main>;
  }

  if (assessment === null) {
    return (
      <main className="min-h-screen bg-slate-900 text-white p-6 flex flex-col items-center justify-center gap-4">
        <p>Asesmen tidak ditemukan.</p>
        <button onClick={() => router.push('/history')} className="px-6 py-3 bg-blue-600 rounded-lg">
          Ke Riwayat
        </button>
      </main>
    );
  }

  const riskStyle = RISK_STYLE[assessment.riskLevel] ?? RISK_STYLE.Optimal;
  const radarPoints = toRadarPoints(assessment.params);

  function handleDownloadPdf() {
    const blob = assessmentToPdf(assessment!);
    downloadBlob(blob, `asesmen-${assessment!.operatorId}-${assessment!.id}.pdf`);
  }

  function handleDownloadCsv() {
    const csv = assessmentToCsv(assessment!);
    downloadBlob(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
      `asesmen-${assessment!.operatorId}-${assessment!.id}.csv`,
    );
  }

  return (
    <main className="min-h-screen bg-slate-900 text-white p-6 max-w-4xl mx-auto">
      <div className="flex justify-between items-start mb-6">
        <div>
          <h1 className="text-2xl font-bold">{assessment.operatorName} ({assessment.operatorId})</h1>
          <p className="text-slate-400">
            {assessment.department} — {new Date(assessment.timestamp).toLocaleString('id-ID')}
          </p>
          <p className="text-slate-400">
            Durasi: {Math.floor(assessment.durationSeconds / 60)}m {assessment.durationSeconds % 60}d
          </p>
        </div>
        <div className="text-right">
          <div className="flex items-center gap-2 justify-end">
            <span style={{ color: riskStyle.color }} className="text-2xl font-bold">{riskStyle.icon}</span>
            <span style={{ color: riskStyle.color }} className="text-xl font-bold">{assessment.riskLevel}</span>
          </div>
          <p className="text-slate-400">Skor: {assessment.totalScore} / {assessment.maxScore}</p>
        </div>
      </div>

      {assessment.unverified && (
        <div className="bg-amber-900/50 border border-amber-700 rounded-lg p-4 mb-6">
          &#9888; <strong>Belum Tervalidasi</strong> — ambang batas &amp; rumus parameter belum
          dikonfirmasi terhadap dokumen standar resmi. Gunakan sebagai indikasi awal,
          bukan keputusan final.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        <div className="bg-slate-800 rounded-lg p-4">
          <RadarChart points={radarPoints} />
        </div>
        <div className="bg-slate-800 rounded-lg p-4">
          <h2 className="font-bold mb-3">Rekomendasi</h2>
          <ul className="list-disc list-inside space-y-1 text-sm text-slate-300">
            {assessment.recommendations.map((rec, i) => <li key={i}>{rec}</li>)}
          </ul>
        </div>
      </div>

      <div className="bg-slate-800 rounded-lg p-4 mb-6 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-slate-400 border-b border-slate-700">
              <th className="p-2">Kode</th><th className="p-2">Nama</th><th className="p-2">Nilai</th>
              <th className="p-2">Satuan</th><th className="p-2">Kategori</th><th className="p-2">Poin</th>
              <th className="p-2">Risiko</th>
            </tr>
          </thead>
          <tbody>
            {assessment.params.map((p) => {
              const style = RISK_STYLE[p.risk] ?? RISK_STYLE.Optimal;
              return (
                <tr key={p.code} className="border-b border-slate-700/50">
                  <td className="p-2 font-mono">{p.code}</td>
                  <td className="p-2">{PARAMETERS[p.code].name}</td>
                  <td className="p-2">{p.value}</td>
                  <td className="p-2">{PARAMETERS[p.code].unit}</td>
                  <td className="p-2">{p.category}</td>
                  <td className="p-2">{p.points}</td>
                  <td className="p-2" style={{ color: style.color }}>{style.icon} {p.risk}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex gap-3">
        <button onClick={handleDownloadPdf} className="px-6 py-3 bg-blue-600 rounded-lg font-semibold">
          Unduh PDF
        </button>
        <button onClick={handleDownloadCsv} className="px-6 py-3 bg-blue-600 rounded-lg font-semibold">
          Unduh CSV
        </button>
        <button onClick={() => router.push('/history')} className="px-6 py-3 bg-slate-600 rounded-lg font-semibold">
          Ke Riwayat
        </button>
      </div>
    </main>
  );
}

export default function ResultsPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-slate-900 text-white p-6">Memuat...</main>}>
      <ResultsContent />
    </Suspense>
  );
}
```

- [ ] **Step 2: Verifikasi type-check**

Run: `npx tsc --noEmit`
Expected: tidak ada error.

- [ ] **Step 3: Verifikasi manual — `npm run dev`**

Run: `npm run dev`, buka `/results?id=1` (setelah setidaknya satu asesmen
tersimpan dari sesi Rencana 2 sebelumnya — kalau belum ada, lewati
verifikasi konten dan cukup cek `/results?id=999` menampilkan "Asesmen
tidak ditemukan").
Expected: halaman menampilkan header, radar chart, tabel, rekomendasi
(atau layar "tidak ditemukan" yang benar untuk id tak valid).

- [ ] **Step 4: Verifikasi manual — `npm run build` (WAJIB, lihat Global Constraints)**

Run: `npm run build`
Expected: build SUKSES, tidak ada error terkait `useSearchParams`/`Suspense`.
Kalau build gagal dengan pesan menyebut `useSearchParams` harus dibungkus
`Suspense`, periksa ulang struktur `ResultsContent`/`ResultsPage` di atas.

- [ ] **Step 5: Verifikasi tsconfig.json**

Run: `git status && git diff tsconfig.json`
Expected: kosong (bersih) — kalau tidak, `git checkout -- tsconfig.json`
sebelum commit.

- [ ] **Step 6: Commit**

```bash
git add app/results/page.tsx
git commit -m "feat: halaman /results - hasil lengkap via query param ?id="
```

---

### Task 8: Modifikasi `app/assessment/page.tsx` — redirect ke `/results`

**Files:**
- Modify: `app/assessment/page.tsx:22` (hapus state `savedId`), `app/assessment/page.tsx:45-64` (`handleStop` + hapus blok konfirmasi)

**Interfaces:**
- Consumes: tidak berubah.
- Produces: tidak ada API baru — hanya perilaku redirect setelah stop.

**Catatan verifikasi:** TIDAK di-TDD. **WAJIB `npm run build`** karena
menyentuh halaman yang sudah ada dan menambah navigasi ke rute baru.

- [ ] **Step 1: Hapus state `savedId`**

Di `app/assessment/page.tsx`, hapus baris (persis setelah deklarasi
`const [manual, setManual] = useState<ManualParamValues>(...)`):
```tsx
  const [savedId, setSavedId] = useState<number | null>(null);
```

- [ ] **Step 2: Ubah `handleStop` jadi redirect**

Ganti:
```tsx
  async function handleStop() {
    const id = await pose.stop(manual);
    setSavedId(id);
  }
```
menjadi:
```tsx
  async function handleStop() {
    const id = await pose.stop(manual);
    router.push(`/results?id=${id}`);
  }
```

- [ ] **Step 3: Hapus blok konfirmasi generik**

Hapus seluruh blok ini (persis setelah `handleStop`, sebelum `return (` utama):
```tsx
  if (savedId !== null) {
    return (
      <main className="min-h-screen bg-slate-900 text-white p-6 flex flex-col items-center justify-center gap-4">
        <h1 className="text-2xl font-bold">Asesmen Tersimpan</h1>
        <p className="text-slate-300">ID asesmen: #{savedId}</p>
        <p className="text-slate-400 text-sm max-w-md text-center">
          Tampilan hasil lengkap (radar chart, rekomendasi) akan tersedia di halaman
          riwayat pada rencana berikutnya. Data sudah tersimpan.
        </p>
        <button onClick={() => router.push('/setup')} className="px-6 py-3 bg-blue-600 rounded-lg">
          Asesmen Baru
        </button>
      </main>
    );
  }
```

- [ ] **Step 4: Verifikasi type-check**

Run: `npx tsc --noEmit`
Expected: tidak ada error.

- [ ] **Step 5: Verifikasi manual**

Run: `npm run dev`, lalu `npm run build` (WAJIB).
Expected keduanya sukses; `handleStop` tidak lagi merujuk `setSavedId`
yang sudah dihapus (kalau `tsc` lolos, ini sudah terjamin).

- [ ] **Step 6: Verifikasi tsconfig.json, lalu commit**

```bash
git status && git diff tsconfig.json
git add app/assessment/page.tsx
git commit -m "feat: redirect ke /results setelah stop, hapus layar konfirmasi generik"
```

---

### Task 9: Halaman `/history`

**Files:**
- Create: `app/history/page.tsx`

**Interfaces:**
- Consumes: `getAllAssessments` dari `@/lib/db/repository`; `StoredAssessment` dari `@/lib/db/schema`; `RiskLevel` dari `@/lib/ergonomics/scoring`.
- Produces: halaman React di rute `/history`.

**Catatan verifikasi:** TIDAK di-TDD. Jalankan `npm run dev` DAN
`npm run build` (halaman baru, sama seperti task-task lain di rencana ini).

- [ ] **Step 1: Implementasi**

`app/history/page.tsx`:
```tsx
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getAllAssessments } from '@/lib/db/repository';
import type { StoredAssessment } from '@/lib/db/schema';
import type { RiskLevel } from '@/lib/ergonomics/scoring';

const RISK_LEVELS: RiskLevel[] = ['Optimal', 'Light Risk', 'Medium Risk', 'High Risk'];

export default function HistoryPage() {
  const [assessments, setAssessments] = useState<StoredAssessment[]>([]);
  const [operatorFilter, setOperatorFilter] = useState('');
  const [riskFilter, setRiskFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useEffect(() => {
    getAllAssessments().then(setAssessments);
  }, []);

  const departments = Array.from(new Set(assessments.map((a) => a.department))).filter(Boolean);

  const filtered = assessments.filter((a) => {
    if (operatorFilter) {
      const q = operatorFilter.toLowerCase();
      if (!a.operatorId.toLowerCase().includes(q) && !a.operatorName.toLowerCase().includes(q)) return false;
    }
    if (riskFilter && a.riskLevel !== riskFilter) return false;
    if (departmentFilter && a.department !== departmentFilter) return false;
    if (dateFrom && a.timestamp < dateFrom) return false;
    if (dateTo && a.timestamp > `${dateTo}T23:59:59.999Z`) return false;
    return true;
  });

  return (
    <main className="min-h-screen bg-slate-900 text-white p-6 max-w-5xl mx-auto">
      <h1 className="text-2xl font-bold mb-4">Riwayat Asesmen</h1>

      <div className="flex flex-wrap gap-3 mb-4 bg-slate-800 p-4 rounded-lg">
        <input
          type="text"
          placeholder="Cari ID/Nama Operator"
          className="p-2 rounded bg-slate-700 text-sm"
          value={operatorFilter}
          onChange={(e) => setOperatorFilter(e.target.value)}
        />
        <select
          className="p-2 rounded bg-slate-700 text-sm"
          value={riskFilter}
          onChange={(e) => setRiskFilter(e.target.value)}
        >
          <option value="">Semua Risiko</option>
          {RISK_LEVELS.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        <select
          className="p-2 rounded bg-slate-700 text-sm"
          value={departmentFilter}
          onChange={(e) => setDepartmentFilter(e.target.value)}
        >
          <option value="">Semua Departemen</option>
          {departments.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <input
          type="date"
          className="p-2 rounded bg-slate-700 text-sm"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
        />
        <input
          type="date"
          className="p-2 rounded bg-slate-700 text-sm"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
        />
      </div>

      <div className="bg-slate-800 rounded-lg overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-slate-400 border-b border-slate-700">
              <th className="p-3">Tanggal</th><th className="p-3">Operator</th><th className="p-3">Departemen</th>
              <th className="p-3">Skor</th><th className="p-3">Risiko</th><th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr><td colSpan={6} className="p-6 text-center text-slate-500">Tidak ada asesmen yang cocok.</td></tr>
            )}
            {filtered.map((a) => (
              <tr key={a.id} className="border-b border-slate-700/50">
                <td className="p-3">{new Date(a.timestamp).toLocaleDateString('id-ID')}</td>
                <td className="p-3">{a.operatorName} ({a.operatorId})</td>
                <td className="p-3">{a.department}</td>
                <td className="p-3">{a.totalScore}/{a.maxScore}</td>
                <td className="p-3">{a.riskLevel}</td>
                <td className="p-3">
                  <Link href={`/results?id=${a.id}`} className="text-blue-400 hover:underline">Lihat</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
```

- [ ] **Step 2: Verifikasi type-check**

Run: `npx tsc --noEmit`
Expected: tidak ada error.

- [ ] **Step 3: Verifikasi manual**

Run: `npm run dev`, buka `/history`.
Expected: tabel tampil (kosong atau berisi tergantung data yang ada);
mengetik di filter operator, memilih dropdown risiko/departemen, dan
mengisi rentang tanggal masing-masing benar-benar mengurangi baris yang
tampil (uji dengan minimal 2 asesmen berbeda kalau tersedia; kalau hanya
ada 0-1 asesmen tersimpan, verifikasi minimal bahwa filter tidak error dan
"Tidak ada asesmen yang cocok" muncul saat filter tidak cocok apa pun).

Run: `npm run build` (WAJIB).
Expected: sukses.

- [ ] **Step 4: Verifikasi tsconfig.json, lalu commit**

```bash
git status && git diff tsconfig.json
git add app/history/page.tsx
git commit -m "feat: halaman /history - tabel + 4 filter (operator/risiko/departemen/tanggal)"
```

---

### Task 10: Halaman `/settings`

**Files:**
- Create: `app/settings/page.tsx`

**Interfaces:**
- Consumes: `getSettings`, `saveSettings`, `AppSettings` dari `@/lib/settings/settings-repo`.
- Produces: halaman React di rute `/settings`.

**Catatan verifikasi:** TIDAK di-TDD.

- [ ] **Step 1: Implementasi**

`app/settings/page.tsx`:
```tsx
'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getSettings, saveSettings, type AppSettings } from '@/lib/settings/settings-repo';

export default function SettingsPage() {
  const router = useRouter();
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [showRecalibrateWarning, setShowRecalibrateWarning] = useState(false);

  useEffect(() => {
    setSettings(getSettings());
  }, []);

  if (!settings) return <main className="min-h-screen bg-slate-900 text-white p-6">Memuat...</main>;

  function handleMirrorChange(mirror: boolean) {
    const next = { ...settings!, mirror };
    setSettings(next);
    saveSettings(next);
  }

  function handleResolutionChange(resolution: AppSettings['resolution']) {
    const next = { ...settings!, resolution };
    setSettings(next);
    saveSettings(next);
    setShowRecalibrateWarning(true);
  }

  return (
    <main className="min-h-screen bg-slate-900 text-white p-6 max-w-lg mx-auto">
      <h1 className="text-2xl font-bold mb-6">Pengaturan</h1>

      <div className="bg-slate-800 rounded-lg p-4 mb-4 flex items-center justify-between">
        <div>
          <p className="font-semibold">Mirror Kamera</p>
          <p className="text-sm text-slate-400">Balik tampilan video secara horizontal.</p>
        </div>
        <input
          type="checkbox"
          checked={settings.mirror}
          onChange={(e) => handleMirrorChange(e.target.checked)}
          className="w-5 h-5"
        />
      </div>

      <div className="bg-slate-800 rounded-lg p-4 mb-4">
        <p className="font-semibold mb-2">Resolusi Kamera</p>
        <select
          className="w-full p-2 rounded bg-slate-700"
          value={settings.resolution}
          onChange={(e) => handleResolutionChange(e.target.value as AppSettings['resolution'])}
        >
          <option value="1280x720">1280x720 (720p)</option>
          <option value="1920x1080">1920x1080 (1080p)</option>
        </select>
      </div>

      {showRecalibrateWarning && (
        <div className="bg-amber-900/50 border border-amber-700 rounded-lg p-4 mb-4">
          <p className="mb-3">
            &#9888; Mengubah resolusi membuat kalibrasi tersimpan tidak akurat lagi.
            Kalibrasi ulang disarankan sebelum asesmen berikutnya.
          </p>
          <button
            onClick={() => router.push('/calibration')}
            className="px-4 py-2 bg-amber-600 rounded-lg font-semibold"
          >
            Kalibrasi Ulang Sekarang
          </button>
        </div>
      )}
    </main>
  );
}
```

- [ ] **Step 2: Verifikasi type-check**

Run: `npx tsc --noEmit`
Expected: tidak ada error.

- [ ] **Step 3: Verifikasi manual**

Run: `npm run dev`, buka `/settings`.
Expected: toggle mirror dan pilihan resolusi tersimpan (reload halaman,
nilai tetap sama — cek DevTools > Application > Local Storage >
`ergonomi_app_settings`). Mengubah resolusi menampilkan peringatan
kalibrasi ulang dengan tombol ke `/calibration` yang berfungsi.

Run: `npm run build` (WAJIB).
Expected: sukses.

- [ ] **Step 4: Verifikasi tsconfig.json, lalu commit**

```bash
git status && git diff tsconfig.json
git add app/settings/page.tsx
git commit -m "feat: halaman /settings - mirror+resolusi + peringatan kalibrasi ulang"
```

---

### Task 11: Terapkan settings (mirror+resolusi) ke kode kamera

**Files:**
- Modify: `hooks/usePoseAssessment.ts` (seluruh file — lihat isi lengkap Step 1)
- Modify: `app/calibration/page.tsx:17-36` (`startCamera`)
- Modify: `app/zones/page.tsx` (fungsi `startCamera`)

**Interfaces:**
- Consumes: `getSettings`, `resolutionDimensions` dari `@/lib/settings/settings-repo`.
- Produces: tidak ada API baru — `drawOverlay` sekarang menghormati
  `mirror`; `getUserMedia` di ketiga file memakai resolusi dari settings.

**Catatan verifikasi:** TIDAK di-TDD.

- [ ] **Step 1: Modifikasi `hooks/usePoseAssessment.ts` — isi lengkap file**

`hooks/usePoseAssessment.ts`:
```ts
'use client';

import { useCallback, useEffect, useRef } from 'react';
import { loadDetector, detectPose } from '../lib/pose/detector';
import type { Pose } from '../lib/pose/geometry';
import { FrameComputer } from '../lib/ergonomics/compute';
import { ValueAggregator } from '../lib/ergonomics/aggregate';
import { finalizeAssessment, type ManualParamValues } from '../lib/ergonomics/finalize';
import { PARAM_CODES, type ParamCode } from '../lib/ergonomics/parameters';
import { scoreParam } from '../lib/ergonomics/scoring';
import { saveAssessment } from '../lib/db/repository';
import type { WorkspaceConfig } from '../lib/db/workspace-schema';
import { useAssessmentStore } from '../store/assessment-store';
import { getSettings, resolutionDimensions } from '../lib/settings/settings-repo';

const SKELETON_CONNECTIONS: [string, string][] = [
  ['left_shoulder', 'right_shoulder'],
  ['left_shoulder', 'left_elbow'], ['left_elbow', 'left_wrist'],
  ['right_shoulder', 'right_elbow'], ['right_elbow', 'right_wrist'],
  ['left_shoulder', 'left_hip'], ['right_shoulder', 'right_hip'], ['left_hip', 'right_hip'],
  ['left_hip', 'left_knee'], ['left_knee', 'left_ankle'],
  ['right_hip', 'right_knee'], ['right_knee', 'right_ankle'],
];

/** Menggambar overlay skeleton, diskalakan ke resolusi video asli (bukan
 * ukuran CSS) — perbaikan temuan #7. Parameter `mirror` membalik gambar
 * secara horizontal agar overlay tetap sejajar dengan feed video yang
 * di-mirror (setting dari /settings, Rencana 3). */
function drawOverlay(canvas: HTMLCanvasElement, video: HTMLVideoElement, pose: Pose, mirror: boolean): void {
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  if (mirror) {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }

  const byName = new Map(pose.keypoints.map((kp) => [kp.name, kp]));
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 2;
  for (const [a, b] of SKELETON_CONNECTIONS) {
    const kpA = byName.get(a);
    const kpB = byName.get(b);
    if (kpA && kpB && kpA.score > 0.3 && kpB.score > 0.3) {
      ctx.beginPath();
      ctx.moveTo(kpA.x, kpA.y);
      ctx.lineTo(kpB.x, kpB.y);
      ctx.stroke();
    }
  }
  for (const kp of pose.keypoints) {
    if (kp.score > 0.3) {
      ctx.beginPath();
      ctx.arc(kp.x, kp.y, 5, 0, 2 * Math.PI);
      ctx.fillStyle = kp.score > 0.5 ? '#10b981' : '#ef4444';
      ctx.fill();
    }
  }
  ctx.restore();
}

export function usePoseAssessment(workspace: WorkspaceConfig) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameComputerRef = useRef(new FrameComputer());
  const aggregatorsRef = useRef<Partial<Record<ParamCode, ValueAggregator>>>({});
  const rafRef = useRef<number | null>(null);
  const runningRef = useRef(false);

  const store = useAssessmentStore();

  const getAggregator = useCallback((code: ParamCode) => {
    if (!aggregatorsRef.current[code]) {
      aggregatorsRef.current[code] = new ValueAggregator();
    }
    return aggregatorsRef.current[code]!;
  }, []);

  const startCamera = useCallback(async () => {
    try {
      const { width, height } = resolutionDimensions(getSettings().resolution);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: width }, height: { ideal: height } },
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      store.setCameraError(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        store.setCameraError('Akses kamera ditolak. Aktifkan izin kamera di pengaturan browser.');
      } else if (err instanceof DOMException && err.name === 'NotFoundError') {
        store.setCameraError('Kamera tidak ditemukan. Pastikan kamera terhubung.');
      } else {
        store.setCameraError('Gagal mengakses kamera. Coba lagi.');
      }
      throw err;
    }
  }, [store]);

  const loop = useCallback(async () => {
    if (!runningRef.current || !videoRef.current) return;
    try {
      const detector = await loadDetector();
      const pose = await detectPose(detector, videoRef.current);
      if (pose) {
        if (canvasRef.current) {
          drawOverlay(canvasRef.current, videoRef.current, pose, getSettings().mirror);
        }
        const { phase, values } = frameComputerRef.current.processFrame({
          pose,
          zones: workspace.zones,
          calibration: workspace.calibration,
        });
        store.setPhase(phase);
        for (const code of Object.keys(values) as ParamCode[]) {
          const value = values[code]!;
          getAggregator(code).push(value);
          store.updateLiveScore(code, scoreParam(code, value));
        }
      }
      store.setCameraError(null);
    } catch {
      store.setCameraError(
        'Gagal memuat model deteksi. Periksa koneksi internet (hanya diperlukan saat pertama kali).',
      );
    }
    if (runningRef.current) {
      rafRef.current = requestAnimationFrame(() => { void loop(); });
    }
  }, [workspace, store, getAggregator]);

  const start = useCallback(async () => {
    await startCamera();
    runningRef.current = true;
    store.setStatus('running');
    void loop();
  }, [startCamera, loop, store]);

  const pause = useCallback(() => {
    runningRef.current = false;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    store.setStatus('paused');
  }, [store]);

  const resume = useCallback(() => {
    runningRef.current = true;
    store.setStatus('running');
    void loop();
  }, [loop, store]);

  const stop = useCallback(
    async (manual: ManualParamValues): Promise<number> => {
      runningRef.current = false;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (videoRef.current?.srcObject) {
        (videoRef.current.srcObject as MediaStream).getTracks().forEach((t) => t.stop());
      }

      const computedStats: Parameters<typeof finalizeAssessment>[0] = {};
      for (const code of PARAM_CODES) {
        const agg = aggregatorsRef.current[code];
        if (agg) computedStats[code] = agg.stats();
      }

      const { params, totalScore, maxScore, riskLevel } = finalizeAssessment(computedStats, manual);
      const durationSeconds = store.startedAt ? Math.round((Date.now() - store.startedAt) / 1000) : 0;

      const id = await saveAssessment({
        operatorId: store.operator?.operatorId ?? '',
        operatorName: store.operator?.operatorName ?? '',
        department: store.operator?.department ?? '',
        taskDesc: store.operator?.taskDesc ?? '',
        timestamp: new Date().toISOString(),
        durationSeconds,
        totalScore,
        maxScore,
        riskLevel,
        unverified: true,
        calibration: workspace.calibration,
        zones: workspace.zones,
        params,
        recommendations: [],
      });

      store.setStatus('stopped');
      return id;
    },
    [store, workspace],
  );

  useEffect(
    () => () => {
      runningRef.current = false;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (videoRef.current?.srcObject) {
        (videoRef.current.srcObject as MediaStream).getTracks().forEach((t) => t.stop());
      }
    },
    [],
  );

  return { videoRef, canvasRef, start, pause, resume, stop };
}
```

- [ ] **Step 2: Modifikasi `app/calibration/page.tsx`**

Ganti fungsi `startCamera` (baris 17-36):
```tsx
  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setError(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        setError('Akses kamera ditolak. Aktifkan izin kamera di pengaturan browser.');
      } else if (err instanceof DOMException && err.name === 'NotFoundError') {
        setError('Kamera tidak ditemukan. Pastikan kamera terhubung.');
      } else {
        setError('Gagal mengakses kamera. Coba lagi.');
      }
    }
  }, []);
```
menjadi:
```tsx
  const startCamera = useCallback(async () => {
    try {
      const { width, height } = resolutionDimensions(getSettings().resolution);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: width }, height: { ideal: height } },
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setError(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        setError('Akses kamera ditolak. Aktifkan izin kamera di pengaturan browser.');
      } else if (err instanceof DOMException && err.name === 'NotFoundError') {
        setError('Kamera tidak ditemukan. Pastikan kamera terhubung.');
      } else {
        setError('Gagal mengakses kamera. Coba lagi.');
      }
    }
  }, []);
```

Tambahkan import baru di bagian atas file (sejajar dengan import lain):
```tsx
import { getSettings, resolutionDimensions } from '@/lib/settings/settings-repo';
```

- [ ] **Step 3: Modifikasi `app/zones/page.tsx`**

Cari fungsi `startCamera` di file ini (pola sama seperti Step 2, dengan
`getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } } })`
di dalamnya) dan lakukan perubahan yang sama: ganti constraints hardcode
dengan `resolutionDimensions(getSettings().resolution)`, dan tambahkan
import `getSettings, resolutionDimensions` dari `@/lib/settings/settings-repo`.

- [ ] **Step 4: Verifikasi type-check**

Run: `npx tsc --noEmit`
Expected: tidak ada error.

- [ ] **Step 5: Verifikasi manual**

Run: `npm run dev`. Di `/settings`, ubah mirror ke aktif, lalu buka
`/assessment` dan mulai asesmen — overlay skeleton harus tampil terbalik
horizontal mengikuti video yang di-mirror. Ubah resolusi ke 1920x1080,
konfirmasi `getUserMedia` di `/calibration`/`/zones`/`/assessment`
meminta resolusi baru (cek `video.videoWidth`/`videoHeight` di
DevTools console kalau kamera tersedia).

Run: `npm run build` (WAJIB).
Expected: sukses.

- [ ] **Step 6: Verifikasi tsconfig.json, lalu commit**

```bash
git status && git diff tsconfig.json
git add hooks/usePoseAssessment.ts app/calibration/page.tsx app/zones/page.tsx
git commit -m "feat: terapkan mirror+resolusi dari settings ke kode kamera (fix #9)"
```

---

## Self-Review

**Spec coverage** (dicek terhadap `docs/superpowers/specs/2026-07-18-rencana-3-hasil-riwayat-settings-design.md`):
- `recommendations.ts` → Task 1 ✓
- `settings-repo.ts` → Task 3 ✓
- `csv.ts` → Task 2 ✓
- `pdf.ts` → Task 6 ✓
- `RadarChart.tsx` + normalisasi per-parameter → Task 4, 5 ✓
- `/results` (satu halaman, dua jalur masuk, via query param bukan dynamic route) → Task 7 ✓
- Modifikasi `/assessment` (hapus konfirmasi generik, redirect) → Task 8 ✓
- `/history` + 4 filter → Task 9 ✓
- `/settings` + peringatan kalibrasi ulang → Task 10 ✓
- Mirror+resolusi diterapkan ke `usePoseAssessment.ts`+kamera pages (fix #9) → Task 11 ✓
- Perbaikan #10 (PDF/CSV sungguhan), #11 (filter sungguhan), #12 (detail sungguhan) → Task 6, 7, 9 ✓
- Penanda "Belum Tervalidasi" di `/results` → Task 7 ✓
- Unit test untuk `recommendations.ts`, `csv.ts` (kriteria selesai #8 spec) → Task 1, 2 ✓

**Placeholder scan:** tidak ada TBD/TODO; setiap step berisi kode lengkap
atau instruksi verifikasi manual yang konkret.

**Type consistency:** `RadarPoint` (Task 4) dipakai identik oleh
`RadarChart.tsx` (Task 5) dan `app/results/page.tsx` (Task 7);
`AppSettings`/`resolutionDimensions` (Task 3) dipakai identik oleh
`usePoseAssessment.ts`, `/calibration`, `/zones`, `/settings` (Task 10, 11);
`maxPointsForCode` (Task 4) dipakai oleh `radar-data.ts` tanpa duplikasi
logika `maxPoints()` yang sudah ada.

**Pelajaran dari rencana sebelumnya diterapkan secara eksplisit:** kelas
bug "lolos `npm run dev`, gagal `npm run build`" (insiden `tsconfig.json`
dan `@mediapipe/pose` di Rencana 2) ditangani proaktif di sini lewat dua
mekanisme: (1) rute `/results` dirancang ulang dari awal untuk menghindari
`generateStaticParams()` sama sekali, bukan ditemukan lewat trial-and-error
saat build; (2) `npm run build` dijadikan wajib di Global Constraints untuk
setiap task yang menyentuh halaman/route baru, bukan opsional.
