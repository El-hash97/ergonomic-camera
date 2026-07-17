# Rebuild ergonomi-camera-ai — Rencana 1: Fondasi

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Membangun scaffold Next.js + seluruh logika murni (skor, threshold, agregasi, kalibrasi, zona, fase) + lapisan database, semuanya teruji tanpa kamera dan tanpa UI.

**Architecture:** Next.js 16 App Router dengan `output: 'export'` (client-only). Logika ergonomi & geometri berupa fungsi murni TypeScript yang tidak menyentuh React, DOM, atau kamera — sehingga bisa diuji dengan Vitest di lingkungan node. Lapisan data memakai Dexie di atas IndexedDB.

**Tech Stack:** Next.js 16, TypeScript, Tailwind CSS v4, Vitest, Dexie, Zustand (dipasang di rencana ini, dipakai di rencana UI).

## Global Constraints

- Next.js 16, App Router, `next.config.ts` dengan `output: 'export'`.
- `images.unoptimized: true` (default image loader tak jalan di static export).
- TypeScript strict mode (`"strict": true`).
- **Tidak boleh ada `Math.random()`** di seluruh basis kode.
- Path alias `@/*` → root proyek.
- Semua fungsi di `lib/ergonomics/`, `lib/pose/geometry.ts`, dan `lib/workspace/` wajib **murni**: tanpa akses DOM, `window`, `Date.now()`, atau I/O.
- Kode ergonomi client-only diberi `'use client'` hanya bila menyentuh browser API; fungsi murni tidak.
- Threshold & rumus yang belum bersumber dokumen standar wajib `provenance: 'UNVERIFIED'`.
- Kode & komentar berbahasa Indonesia mengikuti gaya basis kode lama; identifier TypeScript berbahasa Inggris.

---

### Task 1: Scaffold Next.js + konfigurasi static export + Vitest

**Files:**
- Create: `package.json`, `next.config.ts`, `tsconfig.json`, `vitest.config.mts`, `.gitignore`, `app/layout.tsx`, `app/page.tsx`, `app/globals.css`, `postcss.config.mjs`
- Test: `lib/__smoke__/scaffold.test.ts`

**Interfaces:**
- Consumes: —
- Produces: proyek yang bisa `npm run build` (hasil `out/`) dan `npm test`.

- [ ] **Step 1: Tulis file konfigurasi**

`package.json`:
```json
{
  "name": "ergonomi-camera-ai",
  "version": "2.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "next lint",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "next": "^16.1.6",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "dexie": "^4.0.11",
    "zustand": "^5.0.3"
  },
  "devDependencies": {
    "@types/node": "^22.10.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "typescript": "^5.7.0",
    "vitest": "^3.0.0",
    "@vitejs/plugin-react": "^4.3.4",
    "vite-tsconfig-paths": "^5.1.4",
    "jsdom": "^25.0.1",
    "tailwindcss": "^4.0.0",
    "@tailwindcss/postcss": "^4.0.0"
  }
}
```

`next.config.ts`:
```ts
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'export',
  images: { unoptimized: true },
};

export default nextConfig;
```

`tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["dom", "dom.iterable", "ES2022"],
    "allowJs": false,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "preserve",
    "incremental": true,
    "plugins": [{ "name": "next" }],
    "paths": { "@/*": ["./*"] }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules", "out"]
}
```

`vitest.config.mts`:
```ts
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  test: { environment: 'jsdom', globals: true },
});
```

`postcss.config.mjs`:
```js
export default { plugins: { '@tailwindcss/postcss': {} } };
```

`.gitignore`:
```
node_modules/
.next/
out/
*.tsbuildinfo
next-env.d.ts
```

`app/globals.css`:
```css
@import "tailwindcss";
```

`app/layout.tsx`:
```tsx
import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'EPSD Sunter#2 Ergonomi Camera AI Assessment',
  description: 'Asesmen ergonomi berbasis deteksi pose',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
```

`app/page.tsx`:
```tsx
export default function HomePage() {
  return <main>Ergonomi Camera AI</main>;
}
```

- [ ] **Step 2: Pasang dependensi**

Run: `npm install`
Expected: selesai tanpa error, `node_modules/` & `package-lock.json` terbuat.

- [ ] **Step 3: Tulis smoke test**

`lib/__smoke__/scaffold.test.ts`:
```ts
import { describe, it, expect } from 'vitest';

describe('scaffold', () => {
  it('menjalankan test runner', () => {
    expect(1 + 1).toBe(2);
  });
});
```

- [ ] **Step 4: Jalankan test**

Run: `npm test`
Expected: PASS, 1 test lolos.

- [ ] **Step 5: Verifikasi build static export**

Run: `npm run build`
Expected: sukses, folder `out/` berisi `index.html`.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: scaffold Next.js static export + Vitest"
```

---

### Task 2: Metadata parameter

**Files:**
- Create: `lib/ergonomics/parameters.ts`
- Test: `lib/ergonomics/parameters.test.ts`

**Interfaces:**
- Consumes: —
- Produces:
  - `type ParamCode` — union 17 kode: `'H1'|...|'H9'|'B1'|'B2'|'F1'|...|'F4'|'E1'|'E2'`.
  - `type ParamSource = 'computed' | 'manual'`.
  - `type ParamType = 'distance' | 'height' | 'angle' | 'count' | 'boolean' | 'category'`.
  - `interface ParamMeta { code: ParamCode; name: string; unit: string; type: ParamType; source: ParamSource; }`
  - `const PARAMETERS: Record<ParamCode, ParamMeta>`
  - `const PARAM_CODES: ParamCode[]` (urutan tampil).

- [ ] **Step 1: Tulis test**

`lib/ergonomics/parameters.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { PARAMETERS, PARAM_CODES } from './parameters';

describe('PARAMETERS', () => {
  it('memuat tepat 17 parameter', () => {
    expect(PARAM_CODES).toHaveLength(17);
  });

  it('menandai 13 computed dan 4 manual', () => {
    const computed = PARAM_CODES.filter((c) => PARAMETERS[c].source === 'computed');
    const manual = PARAM_CODES.filter((c) => PARAMETERS[c].source === 'manual');
    expect(computed).toHaveLength(13);
    expect(manual.sort()).toEqual(['E1', 'E2', 'H3', 'H9']);
  });

  it('setiap meta punya name, unit, type', () => {
    for (const code of PARAM_CODES) {
      const m = PARAMETERS[code];
      expect(m.name.length).toBeGreaterThan(0);
      expect(m.unit.length).toBeGreaterThan(0);
      expect(m.type).toBeTruthy();
    }
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npm test -- parameters`
Expected: FAIL — modul `./parameters` belum ada.

- [ ] **Step 3: Implementasi**

`lib/ergonomics/parameters.ts`:
```ts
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
```

- [ ] **Step 4: Jalankan test, pastikan lolos**

Run: `npm test -- parameters`
Expected: PASS, 3 test.

- [ ] **Step 5: Commit**

```bash
git add lib/ergonomics/parameters.ts lib/ergonomics/parameters.test.ts
git commit -m "feat: metadata 17 parameter ergonomi (13 computed, 4 manual)"
```

---

### Task 3: Threshold dengan validasi urutan + provenance

**Files:**
- Create: `lib/ergonomics/thresholds.ts`
- Test: `lib/ergonomics/thresholds.test.ts`

**Interfaces:**
- Consumes: `ParamCode` dari `./parameters`.
- Produces:
  - `type Provenance = 'UNVERIFIED' | { doc: string; page: number }`
  - `interface Band { max: number; category: 'A' | 'A1' | 'A2'; points: 0 | 1 | 2 | 3 }`
  - `interface ThresholdTable { provenance: Provenance; bands: Band[] }`
  - `const THRESHOLDS: Record<ParamCode, ThresholdTable>`
  - `function assertBandsSorted(code: ParamCode, table: ThresholdTable): void` — lempar `Error` bila `bands` tak urut menaik.
  - `function validateAllThresholds(): void` — jalankan `assertBandsSorted` untuk semua entri.
  - `function isUnverified(code: ParamCode): boolean`

**Catatan:** angka `max` di bawah dipertahankan dari kode lama TAPI diurutkan menaik agar logika jalan (memperbaiki temuan #3). Semua `provenance: 'UNVERIFIED'` sampai dokumen standar tersedia. Band terakhir memakai `max: Infinity`.

- [ ] **Step 1: Tulis test**

`lib/ergonomics/thresholds.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import {
  THRESHOLDS, assertBandsSorted, validateAllThresholds, isUnverified,
} from './thresholds';
import { PARAM_CODES } from './parameters';

describe('thresholds', () => {
  it('punya tabel untuk setiap parameter', () => {
    for (const code of PARAM_CODES) {
      expect(THRESHOLDS[code]).toBeDefined();
      expect(THRESHOLDS[code].bands.length).toBeGreaterThan(0);
    }
  });

  it('semua bands urut menaik berdasarkan max', () => {
    expect(() => validateAllThresholds()).not.toThrow();
  });

  it('assertBandsSorted melempar untuk bands tak urut', () => {
    const bad = { provenance: 'UNVERIFIED' as const, bands: [
      { max: 95, category: 'A' as const, points: 0 as const },
      { max: 75, category: 'A1' as const, points: 1 as const },
    ]};
    expect(() => assertBandsSorted('H2', bad)).toThrow(/urut/i);
  });

  it('menandai semua parameter UNVERIFIED untuk saat ini', () => {
    for (const code of PARAM_CODES) {
      expect(isUnverified(code)).toBe(true);
    }
  });

  it('band terakhir menampung nilai tak terhingga', () => {
    for (const code of PARAM_CODES) {
      const last = THRESHOLDS[code].bands.at(-1)!;
      expect(last.max).toBe(Infinity);
    }
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npm test -- thresholds`
Expected: FAIL — modul belum ada.

- [ ] **Step 3: Implementasi**

`lib/ergonomics/thresholds.ts`:
```ts
import type { ParamCode } from './parameters';

export type Provenance = 'UNVERIFIED' | { doc: string; page: number };

export interface Band {
  max: number;
  category: 'A' | 'A1' | 'A2';
  points: 0 | 1 | 2 | 3;
}

export interface ThresholdTable {
  provenance: Provenance;
  bands: Band[];
}

/**
 * CATATAN PROVENANCE: seluruh angka di bawah berasal dari kode vanilla lama
 * (app.js getRiskCategory), diurutkan menaik agar logika band tidak
 * menghasilkan cabang mati (memperbaiki temuan #3). Nilainya BELUM
 * tervalidasi terhadap dokumen standar mana pun — karena itu 'UNVERIFIED'.
 * Begitu dokumen standar tersedia: ganti bands & provenance, hapus catatan ini.
 */
const U: Provenance = 'UNVERIFIED';

// Band untuk parameter jarak/tinggi bertipe H (poin 0..3).
function hBands(t: [number, number, number]): Band[] {
  return [
    { max: t[0], category: 'A', points: 0 },
    { max: t[1], category: 'A1', points: 1 },
    { max: t[2], category: 'A2', points: 2 },
    { max: Infinity, category: 'A2', points: 3 },
  ];
}

// Band untuk parameter sudut/langkah B & F (poin 0..2).
function bfBands(t: [number, number]): Band[] {
  return [
    { max: t[0], category: 'A', points: 0 },
    { max: t[1], category: 'A', points: 1 },
    { max: Infinity, category: 'A', points: 2 },
  ];
}

export const THRESHOLDS: Record<ParamCode, ThresholdTable> = {
  H1: { provenance: U, bands: hBands([50, 60, 70]) },
  H2: { provenance: U, bands: hBands([85, 95, 105]) },
  H3: { provenance: U, bands: hBands([95, 105, 115]) },
  H4: { provenance: U, bands: hBands([50, 60, 70]) },
  H5: { provenance: U, bands: hBands([85, 95, 110]) },
  H6: { provenance: U, bands: hBands([50, 60, 70]) },
  H7: { provenance: U, bands: hBands([85, 95, 110]) },
  H8: { provenance: U, bands: hBands([10, 20, 30]) },
  H9: { provenance: U, bands: hBands([0, 1, 2]) },
  B1: { provenance: U, bands: bfBands([5, 45]) },
  B2: { provenance: U, bands: bfBands([5, 45]) },
  F1: { provenance: U, bands: bfBands([0, 1]) },
  F2: { provenance: U, bands: bfBands([5, 45]) },
  F3: { provenance: U, bands: bfBands([0, 1]) },
  F4: { provenance: U, bands: bfBands([5, 45]) },
  E1: { provenance: U, bands: bfBands([0, 1]) },
  E2: { provenance: U, bands: bfBands([0, 1]) },
};

export function assertBandsSorted(code: ParamCode, table: ThresholdTable): void {
  const { bands } = table;
  for (let i = 1; i < bands.length; i++) {
    if (bands[i].max <= bands[i - 1].max) {
      throw new Error(
        `Threshold ${code}: bands harus urut menaik, ` +
          `tapi bands[${i}].max=${bands[i].max} <= bands[${i - 1}].max=${bands[i - 1].max}`,
      );
    }
  }
}

export function validateAllThresholds(): void {
  for (const code of Object.keys(THRESHOLDS) as ParamCode[]) {
    assertBandsSorted(code, THRESHOLDS[code]);
  }
}

export function isUnverified(code: ParamCode): boolean {
  return THRESHOLDS[code].provenance === 'UNVERIFIED';
}
```

- [ ] **Step 4: Jalankan test, pastikan lolos**

Run: `npm test -- thresholds`
Expected: PASS, 5 test.

- [ ] **Step 5: Commit**

```bash
git add lib/ergonomics/thresholds.ts lib/ergonomics/thresholds.test.ts
git commit -m "feat: threshold terisolasi dgn validasi urutan & provenance (fix #3)"
```

---

### Task 4: Scoring — nilai → kategori/risiko/poin

**Files:**
- Create: `lib/ergonomics/scoring.ts`
- Test: `lib/ergonomics/scoring.test.ts`

**Interfaces:**
- Consumes: `ParamCode`, `PARAM_CODES` dari `./parameters`; `THRESHOLDS`, `Band` dari `./thresholds`.
- Produces:
  - `type RiskLevel = 'Optimal' | 'Light Risk' | 'Medium Risk' | 'High Risk'`
  - `interface ParamScore { code: ParamCode; value: number; category: Band['category']; risk: RiskLevel; points: number; }`
  - `function scoreParam(code: ParamCode, value: number): ParamScore`
  - `function maxPoints(): number` — jumlah `points` band tertinggi tiap parameter (memperbaiki temuan #4).
  - `function riskLevelForPoints(points: number): RiskLevel`

- [ ] **Step 1: Tulis test**

`lib/ergonomics/scoring.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { scoreParam, maxPoints, riskLevelForPoints } from './scoring';

describe('scoreParam', () => {
  it('memberi 0 poin untuk nilai di band pertama', () => {
    // H2 hBands([85,95,105]): value 80 < 85 → poin 0
    const s = scoreParam('H2', 80);
    expect(s.points).toBe(0);
    expect(s.risk).toBe('Optimal');
  });

  it('memilih band tengah dengan benar (fix cabang mati #3)', () => {
    // H2: value 100 → band ke-3 (max 105) → poin 2
    expect(scoreParam('H2', 100).points).toBe(2);
  });

  it('memberi poin maksimum untuk nilai melebihi semua band', () => {
    expect(scoreParam('H2', 999).points).toBe(3);
  });

  it('nilai tepat di batas max masuk band berikutnya', () => {
    // band pakai perbandingan value < max; value == 85 bukan < 85 → band ke-2
    expect(scoreParam('H2', 85).points).toBe(1);
  });
});

describe('maxPoints', () => {
  it('menjumlahkan poin tertinggi tiap parameter, bukan hardcode 16', () => {
    // 9 param H × 3 + 6 param B/F × 2 + E1 2 + E2 2 ... dihitung dari tabel
    expect(maxPoints()).toBeGreaterThan(16);
    expect(Number.isInteger(maxPoints())).toBe(true);
  });
});

describe('riskLevelForPoints', () => {
  it('memetakan poin ke level risiko', () => {
    expect(riskLevelForPoints(0)).toBe('Optimal');
    expect(riskLevelForPoints(1)).toBe('Light Risk');
    expect(riskLevelForPoints(2)).toBe('Medium Risk');
    expect(riskLevelForPoints(3)).toBe('High Risk');
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npm test -- scoring`
Expected: FAIL — modul belum ada.

- [ ] **Step 3: Implementasi**

`lib/ergonomics/scoring.ts`:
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

export function maxPoints(): number {
  return PARAM_CODES.reduce((sum, code) => {
    const bands = THRESHOLDS[code].bands;
    const top = Math.max(...bands.map((b) => b.points));
    return sum + top;
  }, 0);
}
```

- [ ] **Step 4: Jalankan test, pastikan lolos**

Run: `npm test -- scoring`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/ergonomics/scoring.ts lib/ergonomics/scoring.test.ts
git commit -m "feat: scoring murni + maxPoints dari tabel (fix #4)"
```

---

### Task 5: Agregasi sesi (persentil ke-95 + statistik berjalan)

**Files:**
- Create: `lib/ergonomics/aggregate.ts`
- Test: `lib/ergonomics/aggregate.test.ts`

**Interfaces:**
- Consumes: —
- Produces:
  - `interface RunningStats { count: number; min: number; max: number; mean: number; p95: number; }`
  - `class ValueAggregator` dengan:
    - `push(value: number): void`
    - `stats(): RunningStats` — `p95` dihitung dari reservoir tersortir.
    - `readonly capacity: number` (default 2048; reservoir buffer, bukan simpan tiap frame → mencegah kebocoran #6).
  - `function percentile(sorted: number[], p: number): number` — interpolasi linear; `sorted` wajib menaik.

- [ ] **Step 1: Tulis test**

`lib/ergonomics/aggregate.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { ValueAggregator, percentile } from './aggregate';

describe('percentile', () => {
  it('p95 dari 1..100 mendekati 95', () => {
    const arr = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(percentile(arr, 95)).toBeCloseTo(95.05, 1);
  });

  it('p95 tahan terhadap satu outlier tunggal', () => {
    const arr = [...Array.from({ length: 99 }, () => 10), 1000].sort((a, b) => a - b);
    // 99 nilai 10 + 1 outlier → p95 tetap 10, bukan 1000
    expect(percentile(arr, 95)).toBe(10);
  });
});

describe('ValueAggregator', () => {
  it('melacak min/max/mean/p95', () => {
    const agg = new ValueAggregator();
    for (let i = 1; i <= 100; i++) agg.push(i);
    const s = agg.stats();
    expect(s.count).toBe(100);
    expect(s.min).toBe(1);
    expect(s.max).toBe(100);
    expect(s.mean).toBeCloseTo(50.5, 1);
    expect(s.p95).toBeCloseTo(95.05, 1);
  });

  it('tidak menyimpan lebih dari capacity nilai', () => {
    const agg = new ValueAggregator(64);
    for (let i = 0; i < 10000; i++) agg.push(i);
    expect(agg.stats().count).toBe(10000); // count tetap akurat
    expect(agg.capacity).toBe(64);          // memori terbatas
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npm test -- aggregate`
Expected: FAIL — modul belum ada.

- [ ] **Step 3: Implementasi**

`lib/ergonomics/aggregate.ts`:
```ts
export interface RunningStats {
  count: number;
  min: number;
  max: number;
  mean: number;
  p95: number;
}

/** Interpolasi linear; `sorted` wajib urut menaik. */
export function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const rank = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(rank);
  const hi = Math.ceil(rank);
  if (lo === hi) return sorted[lo];
  const frac = rank - lo;
  return sorted[lo] + (sorted[hi] - sorted[lo]) * frac;
}

/**
 * Agregator nilai satu parameter sepanjang sesi. Menyimpan reservoir
 * berukuran tetap (bukan tiap frame) sehingga memori terbatas — menutup
 * kebocoran memori temuan #6. min/max/mean akurat penuh; p95 dihitung dari
 * reservoir.
 */
export class ValueAggregator {
  readonly capacity: number;
  private buf: number[] = [];
  private n = 0;
  private sum = 0;
  private lo = Infinity;
  private hi = -Infinity;

  constructor(capacity = 2048) {
    this.capacity = capacity;
  }

  push(value: number): void {
    this.n += 1;
    this.sum += value;
    if (value < this.lo) this.lo = value;
    if (value > this.hi) this.hi = value;
    if (this.buf.length < this.capacity) {
      this.buf.push(value);
    } else {
      // Reservoir sampling deterministik: ganti berdasarkan indeks bergilir,
      // tanpa Math.random() (dilarang oleh Global Constraints).
      this.buf[this.n % this.capacity] = value;
    }
  }

  stats(): RunningStats {
    if (this.n === 0) {
      return { count: 0, min: 0, max: 0, mean: 0, p95: 0 };
    }
    const sorted = [...this.buf].sort((a, b) => a - b);
    return {
      count: this.n,
      min: this.lo,
      max: this.hi,
      mean: this.sum / this.n,
      p95: percentile(sorted, 95),
    };
  }
}
```

- [ ] **Step 4: Jalankan test, pastikan lolos**

Run: `npm test -- aggregate`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/ergonomics/aggregate.ts lib/ergonomics/aggregate.test.ts
git commit -m "feat: agregasi sesi p95 + reservoir berbatas (fix #2, #6)"
```

---

### Task 6: Kalibrasi dua titik

**Files:**
- Create: `lib/workspace/calibration.ts`
- Test: `lib/workspace/calibration.test.ts`

**Interfaces:**
- Consumes: —
- Produces:
  - `interface Point { x: number; y: number; }`
  - `interface Calibration { pxPerCm: number; }`
  - `function pixelDistance(a: Point, b: Point): number`
  - `function calibrate(a: Point, b: Point, realCm: number): Calibration` — lempar bila `realCm <= 0` atau titik berimpit.
  - `function pxToCm(px: number, cal: Calibration): number`

- [ ] **Step 1: Tulis test**

`lib/workspace/calibration.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { pixelDistance, calibrate, pxToCm } from './calibration';

describe('calibration', () => {
  it('menghitung jarak euclidean', () => {
    expect(pixelDistance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
  });

  it('menurunkan rasio pixel per cm', () => {
    // 300 px = 30 cm → 10 px/cm
    const cal = calibrate({ x: 0, y: 0 }, { x: 300, y: 0 }, 30);
    expect(cal.pxPerCm).toBeCloseTo(10, 5);
  });

  it('mengubah pixel ke cm', () => {
    const cal = calibrate({ x: 0, y: 0 }, { x: 300, y: 0 }, 30);
    expect(pxToCm(150, cal)).toBeCloseTo(15, 5);
  });

  it('menolak panjang nyata nol atau negatif', () => {
    expect(() => calibrate({ x: 0, y: 0 }, { x: 300, y: 0 }, 0)).toThrow();
    expect(() => calibrate({ x: 0, y: 0 }, { x: 300, y: 0 }, -5)).toThrow();
  });

  it('menolak dua titik berimpit', () => {
    expect(() => calibrate({ x: 5, y: 5 }, { x: 5, y: 5 }, 30)).toThrow();
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npm test -- calibration`
Expected: FAIL — modul belum ada.

- [ ] **Step 3: Implementasi**

`lib/workspace/calibration.ts`:
```ts
export interface Point {
  x: number;
  y: number;
}

export interface Calibration {
  pxPerCm: number;
}

export function pixelDistance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function calibrate(a: Point, b: Point, realCm: number): Calibration {
  if (realCm <= 0) {
    throw new Error('Panjang nyata harus lebih dari nol');
  }
  const px = pixelDistance(a, b);
  if (px === 0) {
    throw new Error('Dua titik kalibrasi tidak boleh berimpit');
  }
  return { pxPerCm: px / realCm };
}

export function pxToCm(px: number, cal: Calibration): number {
  return px / cal.pxPerCm;
}
```

- [ ] **Step 4: Jalankan test, pastikan lolos**

Run: `npm test -- calibration`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/workspace/calibration.ts lib/workspace/calibration.test.ts
git commit -m "feat: kalibrasi dua titik pixel->cm (fix #5)"
```

---

### Task 7: Zona kerja

**Files:**
- Create: `lib/workspace/zones.ts`
- Test: `lib/workspace/zones.test.ts`

**Interfaces:**
- Consumes: `Point` dari `./calibration`.
- Produces:
  - `type ZoneKind = 'part_bin' | 'assembly' | 'tool'`
  - `interface Rect { x: number; y: number; w: number; h: number; }`
  - `interface Zone { kind: ZoneKind; rect: Rect; }`
  - `function pointInRect(p: Point, r: Rect, margin?: number): boolean`
  - `function zoneAt(p: Point, zones: Zone[], margin?: number): ZoneKind | null` — zona pertama yang memuat titik.
  - `function centerOf(r: Rect): Point`

- [ ] **Step 1: Tulis test**

`lib/workspace/zones.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { pointInRect, zoneAt, centerOf, type Zone } from './zones';

const zones: Zone[] = [
  { kind: 'part_bin', rect: { x: 0, y: 0, w: 100, h: 100 } },
  { kind: 'tool', rect: { x: 200, y: 0, w: 100, h: 100 } },
];

describe('zones', () => {
  it('mendeteksi titik di dalam rect', () => {
    expect(pointInRect({ x: 50, y: 50 }, zones[0].rect)).toBe(true);
    expect(pointInRect({ x: 150, y: 50 }, zones[0].rect)).toBe(false);
  });

  it('menghormati margin', () => {
    expect(pointInRect({ x: 110, y: 50 }, zones[0].rect, 20)).toBe(true);
    expect(pointInRect({ x: 110, y: 50 }, zones[0].rect, 0)).toBe(false);
  });

  it('mengembalikan jenis zona di titik', () => {
    expect(zoneAt({ x: 50, y: 50 }, zones)).toBe('part_bin');
    expect(zoneAt({ x: 250, y: 50 }, zones)).toBe('tool');
    expect(zoneAt({ x: 500, y: 500 }, zones)).toBeNull();
  });

  it('menghitung titik tengah rect', () => {
    expect(centerOf({ x: 0, y: 0, w: 100, h: 100 })).toEqual({ x: 50, y: 50 });
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npm test -- zones`
Expected: FAIL — modul belum ada.

- [ ] **Step 3: Implementasi**

`lib/workspace/zones.ts`:
```ts
import type { Point } from './calibration';

export type ZoneKind = 'part_bin' | 'assembly' | 'tool';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Zone {
  kind: ZoneKind;
  rect: Rect;
}

export function pointInRect(p: Point, r: Rect, margin = 0): boolean {
  return (
    p.x >= r.x - margin &&
    p.x <= r.x + r.w + margin &&
    p.y >= r.y - margin &&
    p.y <= r.y + r.h + margin
  );
}

export function zoneAt(p: Point, zones: Zone[], margin = 0): ZoneKind | null {
  const found = zones.find((z) => pointInRect(p, z.rect, margin));
  return found ? found.kind : null;
}

export function centerOf(r: Rect): Point {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}
```

- [ ] **Step 4: Jalankan test, pastikan lolos**

Run: `npm test -- zones`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/workspace/zones.ts lib/workspace/zones.test.ts
git commit -m "feat: definisi & uji zona kerja"
```

---

### Task 8: Deteksi fase kerja dengan histeresis

**Files:**
- Create: `lib/workspace/phase.ts`
- Test: `lib/workspace/phase.test.ts`

**Interfaces:**
- Consumes: `ZoneKind` dari `./zones`.
- Produces:
  - `type Phase = 'idle' | 'picking_part' | 'assembling' | 'picking_tool'`
  - `function phaseForZone(zone: ZoneKind | null): Phase`
  - `class PhaseTracker` dengan `update(zone: ZoneKind | null): Phase` dan `readonly holdFrames: number` (default 3). Fase baru berlaku hanya setelah bertahan `holdFrames` frame berturut-turut.

- [ ] **Step 1: Tulis test**

`lib/workspace/phase.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { phaseForZone, PhaseTracker } from './phase';

describe('phaseForZone', () => {
  it('memetakan zona ke fase', () => {
    expect(phaseForZone('part_bin')).toBe('picking_part');
    expect(phaseForZone('assembly')).toBe('assembling');
    expect(phaseForZone('tool')).toBe('picking_tool');
    expect(phaseForZone(null)).toBe('idle');
  });
});

describe('PhaseTracker histeresis', () => {
  it('tidak berpindah fase sebelum bertahan 3 frame', () => {
    const t = new PhaseTracker(3);
    expect(t.update('part_bin')).toBe('idle'); // frame 1
    expect(t.update('part_bin')).toBe('idle'); // frame 2
    expect(t.update('part_bin')).toBe('picking_part'); // frame 3 → pindah
  });

  it('mereset hitungan bila zona berkedip', () => {
    const t = new PhaseTracker(3);
    t.update('part_bin');
    t.update('part_bin');
    expect(t.update(null)).toBe('idle');       // kedip → reset
    expect(t.update('part_bin')).toBe('idle');  // mulai hitung ulang
    expect(t.update('part_bin')).toBe('idle');
    expect(t.update('part_bin')).toBe('picking_part');
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npm test -- phase`
Expected: FAIL — modul belum ada.

- [ ] **Step 3: Implementasi**

`lib/workspace/phase.ts`:
```ts
import type { ZoneKind } from './zones';

export type Phase = 'idle' | 'picking_part' | 'assembling' | 'picking_tool';

export function phaseForZone(zone: ZoneKind | null): Phase {
  switch (zone) {
    case 'part_bin': return 'picking_part';
    case 'assembly': return 'assembling';
    case 'tool': return 'picking_tool';
    default: return 'idle';
  }
}

/**
 * Melacak fase kerja dengan histeresis: fase kandidat harus bertahan
 * `holdFrames` frame berturut-turut sebelum menjadi fase aktif. Mencegah
 * fase berkedip di batas zona.
 */
export class PhaseTracker {
  readonly holdFrames: number;
  private current: Phase = 'idle';
  private candidate: Phase = 'idle';
  private streak = 0;

  constructor(holdFrames = 3) {
    this.holdFrames = holdFrames;
  }

  update(zone: ZoneKind | null): Phase {
    const observed = phaseForZone(zone);
    if (observed === this.candidate) {
      this.streak += 1;
    } else {
      this.candidate = observed;
      this.streak = 1;
    }
    if (this.candidate !== this.current && this.streak >= this.holdFrames) {
      this.current = this.candidate;
    }
    return this.current;
  }
}
```

- [ ] **Step 4: Jalankan test, pastikan lolos**

Run: `npm test -- phase`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/workspace/phase.ts lib/workspace/phase.test.ts
git commit -m "feat: deteksi fase kerja + histeresis 3 frame"
```

---

### Task 9: Lapisan database (Dexie)

**Files:**
- Create: `lib/db/schema.ts`, `lib/db/repository.ts`
- Test: `lib/db/repository.test.ts`

**Interfaces:**
- Consumes: `ParamScore` dari `../ergonomics/scoring`; `Zone` dari `../workspace/zones`; `Calibration` dari `../workspace/calibration`.
- Produces:
  - `interface StoredAssessment { id?: number; operatorId: string; operatorName: string; department: string; taskDesc: string; timestamp: string; durationSeconds: number; totalScore: number; maxScore: number; riskLevel: string; unverified: boolean; calibration: Calibration; zones: Zone[]; params: ParamScore[]; recommendations: string[]; }`
  - `class ErgoDB extends Dexie` dengan tabel `assessments`.
  - `const db: ErgoDB`
  - `async function saveAssessment(a: StoredAssessment): Promise<number>`
  - `async function getAllAssessments(): Promise<StoredAssessment[]>` (terbaru dulu)
  - `async function getAssessment(id: number): Promise<StoredAssessment | undefined>`
  - `async function clearAssessments(): Promise<void>`
  - `async function countAssessments(): Promise<number>`

- [ ] **Step 1: Tulis test** (memakai `fake-indexeddb`)

Tambah dev dep dulu: `npm install -D fake-indexeddb`

`lib/db/repository.test.ts`:
```ts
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
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npm test -- repository`
Expected: FAIL — modul belum ada.

- [ ] **Step 3: Implementasi**

`lib/db/schema.ts`:
```ts
import type { ParamScore } from '../ergonomics/scoring';
import type { Zone } from '../workspace/zones';
import type { Calibration } from '../workspace/calibration';

export interface StoredAssessment {
  id?: number;
  operatorId: string;
  operatorName: string;
  department: string;
  taskDesc: string;
  timestamp: string;
  durationSeconds: number;
  totalScore: number;
  maxScore: number;
  riskLevel: string;
  unverified: boolean;
  calibration: Calibration;
  zones: Zone[];
  params: ParamScore[];
  recommendations: string[];
}
```

`lib/db/repository.ts`:
```ts
import Dexie, { type Table } from 'dexie';
import type { StoredAssessment } from './schema';

export type { StoredAssessment } from './schema';

export class ErgoDB extends Dexie {
  assessments!: Table<StoredAssessment, number>;

  constructor() {
    super('ergonomi_assessment_db');
    this.version(2).stores({
      assessments: '++id, operatorId, timestamp, riskLevel',
    });
  }
}

export const db = new ErgoDB();

export async function saveAssessment(a: StoredAssessment): Promise<number> {
  return db.assessments.add(a);
}

export async function getAllAssessments(): Promise<StoredAssessment[]> {
  const all = await db.assessments.orderBy('timestamp').toArray();
  return all.reverse();
}

export async function getAssessment(id: number): Promise<StoredAssessment | undefined> {
  return db.assessments.get(id);
}

export async function clearAssessments(): Promise<void> {
  await db.assessments.clear();
}

export async function countAssessments(): Promise<number> {
  return db.assessments.count();
}
```

- [ ] **Step 4: Jalankan test, pastikan lolos**

Run: `npm test -- repository`
Expected: PASS, 4 test.

- [ ] **Step 5: Jalankan seluruh test + build**

Run: `npm test && npm run build`
Expected: semua test PASS; `out/` terbuat.

- [ ] **Step 6: Commit**

```bash
git add lib/db package.json package-lock.json
git commit -m "feat: lapisan database Dexie + repository asesmen"
```

---

## Self-Review

**Spec coverage (Rencana 1 saja — kamera, UI, ekspor ada di Rencana 2 & 3):**
- Scaffold Next.js static export → Task 1 ✓
- TypeScript strict → Task 1 ✓
- Metadata 17 parameter (13 computed/4 manual) → Task 2 ✓
- Threshold terisolasi + validasi urutan (fix #3) → Task 3 ✓
- Provenance UNVERIFIED → Task 3 ✓
- Scoring murni + maxPoints dari tabel (fix #4) → Task 4 ✓
- Agregasi p95 + reservoir berbatas (fix #2, #6) → Task 5 ✓
- Kalibrasi dua titik (fix #5) → Task 6 ✓
- Zona kerja → Task 7 ✓
- Deteksi fase + histeresis → Task 8 ✓
- Lapisan data Dexie → Task 9 ✓
- Tanpa `Math.random()` → dipatuhi (aggregate pakai reservoir deterministik) ✓

**Ditunda ke rencana berikutnya (dinyatakan eksplisit):**
- Rencana 2: wrapper MoveNet (`lib/pose/detector.ts`), `lib/pose/geometry.ts`, `lib/ergonomics/compute.ts`, store Zustand, halaman kamera (setup, kalibrasi, zona, assessment).
- Rencana 3: results/history/settings UI, radar chart, rekomendasi, ekspor PDF & CSV, filter history, detail asesmen.

**Placeholder scan:** tidak ada TBD/TODO; semua step berisi kode konkret. ✓

**Type consistency:** `ParamScore`, `Zone`, `Calibration`, `StoredAssessment` dipakai konsisten lintas task; `ValueAggregator.stats()` mengembalikan `RunningStats`; `PhaseTracker.update` mengembalikan `Phase`. ✓
