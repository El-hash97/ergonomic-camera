# Rencana 2: Kamera + Deteksi Pose — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menyambungkan MoveNet ke logika murni Rencana 1, dan membangun 4 halaman kamera (setup, kalibrasi, zona, asesmen langsung) sehingga aplikasi bisa dipakai mengambil satu asesmen utuh dari awal sampai tersimpan.

**Architecture:** `lib/pose/` (geometry + MoveNet wrapper) dan `lib/ergonomics/compute.ts` (FrameComputer, stateful-tapi-murni seperti `PhaseTracker`) tetap teruji tanpa kamera. Satu hook `usePoseAssessment` membungkus kamera+loop+store; halaman React murni presentasional.

**Tech Stack:** `@tensorflow-models/pose-detection` + `@tensorflow/tfjs-core/converter/backend-webgl` (MoveNet SinglePose Lightning), Zustand (store), Dexie (tabel `workspaceConfig` baru).

## Global Constraints

- TypeScript strict mode; tidak ada `Math.random()` di mana pun.
- `lib/pose/geometry.ts`, `lib/pose/step-counter.ts`, `lib/ergonomics/compute.ts`, `lib/ergonomics/finalize.ts` wajib murni: tanpa DOM/`window`/I/O — pola yang sama seperti `PhaseTracker` Rencana 1 (stateful lewat `this`, tapi diuji dengan memanggil method berurutan).
- `lib/pose/detector.ts`, `hooks/usePoseAssessment.ts`, dan keempat halaman TIDAK di-TDD — diverifikasi manual lewat `npm run dev` di browser, dinyatakan eksplisit di setiap task, bukan disamarkan sebagai "sudah diuji".
- Semua fungsi/tipe dari Rencana 1 (`lib/ergonomics/{parameters,thresholds,scoring,aggregate}.ts`, `lib/workspace/{calibration,zones,phase}.ts`, `lib/db/{schema,repository}.ts`) dipakai APA ADANYA — tidak ada bentuk data baru untuk konsep yang sudah punya tipe.
- Path alias `@/*` → root proyek (sudah ada dari Rencana 1 Task 1).
- Kode & komentar berbahasa Indonesia mengikuti gaya basis kode; identifier TypeScript berbahasa Inggris.
- `git diff --exit-code -- tsconfig.json` (atau setara) wajib terpasang sebagai guard sebelum `dev`/`build`/`commit` — insiden auto-rewrite `tsconfig.json` sudah terjadi 2× di Rencana 1.

---

### Task 1: Guard `tsconfig.json`

**Files:**
- Create: `scripts/check-tsconfig.mjs`, `scripts/install-git-hooks.mjs`
- Modify: `package.json` (tambah scripts `predev`, `prebuild`, `prepare`)

**Interfaces:**
- Consumes: —
- Produces: exit code 0/1 dari `node scripts/check-tsconfig.mjs`; file `.git/hooks/pre-commit` setelah `npm run prepare`.

- [ ] **Step 1: Tulis skrip pemeriksa**

`scripts/check-tsconfig.mjs`:
```js
#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const path = fileURLToPath(new URL('../tsconfig.json', import.meta.url));
const config = JSON.parse(readFileSync(path, 'utf-8'));
const jsx = config.compilerOptions?.jsx;

if (jsx !== 'preserve') {
  console.error(
    '\n✖ tsconfig.json punya "jsx": "' + jsx + '" alih-alih "preserve".\n' +
      '  Ini biasanya berarti `next build`/`next dev` menulis ulang file ini secara\n' +
      '  otomatis (sudah terjadi 2x di proyek ini). "preserve" WAJIB: Next.js\n' +
      '  melakukan transform JSX sendiri lewat SWC, tsc tidak boleh ikut mengubah JSX.\n\n' +
      '  Perbaikan: git checkout -- tsconfig.json   (jika perubahan belum di-commit)\n' +
      '             atau set "jsx": "preserve" secara manual lalu commit.\n',
  );
  process.exit(1);
}

console.log('✓ tsconfig.json OK (jsx: preserve)');
```

`scripts/install-git-hooks.mjs`:
```js
#!/usr/bin/env node
import { writeFileSync, mkdirSync, chmodSync } from 'node:fs';
import { execSync } from 'node:child_process';

const gitDir = execSync('git rev-parse --git-dir', { encoding: 'utf-8' }).trim();
const hooksDir = `${gitDir}/hooks`;
mkdirSync(hooksDir, { recursive: true });

const hookPath = `${hooksDir}/pre-commit`;
const hookScript =
  '#!/bin/sh\n' +
  'node "$(git rev-parse --show-toplevel)/scripts/check-tsconfig.mjs" || exit 1\n';

writeFileSync(hookPath, hookScript);
chmodSync(hookPath, 0o755);
console.log('✓ pre-commit hook terpasang (memeriksa tsconfig.json)');
```

- [ ] **Step 2: Tambahkan scripts di `package.json`**

Tambahkan tiga baris berikut ke objek `"scripts"` (sejajar dengan `"dev"`, `"build"`, dst. yang sudah ada):
```json
    "predev": "node scripts/check-tsconfig.mjs",
    "prebuild": "node scripts/check-tsconfig.mjs",
    "prepare": "node scripts/install-git-hooks.mjs",
```

- [ ] **Step 3: Verifikasi manual — skrip mendeteksi tsconfig yang benar**

Run: `node scripts/check-tsconfig.mjs`
Expected: `✓ tsconfig.json OK (jsx: preserve)`, exit code 0.

- [ ] **Step 4: Verifikasi manual — skrip menolak tsconfig yang rusak**

Ubah sementara `tsconfig.json`: ganti `"jsx": "preserve"` menjadi `"jsx": "react-jsx"`.
Run: `node scripts/check-tsconfig.mjs`
Expected: pesan error di atas tercetak, exit code 1 (`echo $?` menunjukkan `1`).

Kembalikan: `git checkout -- tsconfig.json`
Run: `node scripts/check-tsconfig.mjs`
Expected: `✓ tsconfig.json OK`, exit code 0.

- [ ] **Step 5: Verifikasi manual — hook pre-commit terpasang dan efektif**

Run: `npm run prepare`
Expected: `✓ pre-commit hook terpasang`; file `.git/hooks/pre-commit` ada.

Rusak lagi tsconfig (`"jsx": "react-jsx"`), lalu:
Run: `git add tsconfig.json && git commit -m "test: harus gagal"`
Expected: commit DITOLAK, pesan error dari `check-tsconfig.mjs` tercetak.

Run: `git checkout -- tsconfig.json && git reset`
Expected: working tree bersih, tsconfig kembali benar.

- [ ] **Step 6: Commit**

```bash
git add scripts/check-tsconfig.mjs scripts/install-git-hooks.mjs package.json
git commit -m "chore: guard tsconfig.json dari auto-rewrite next build/dev"
```

---

### Task 2: `lib/pose/geometry.ts` — fungsi murni geometri pose

**Files:**
- Create: `lib/pose/geometry.ts`
- Test: `lib/pose/geometry.test.ts`

**Interfaces:**
- Consumes: `Point` dari `../workspace/calibration`.
- Produces:
  - `interface Keypoint { name: string; x: number; y: number; score: number }`
  - `interface Pose { keypoints: Keypoint[]; score: number }`
  - `function getKeypoint(pose: Pose, name: string): Keypoint | undefined`
  - `function isConfident(kp: Keypoint | undefined, minScore?: number): kp is Keypoint`
  - `function betterOf(a: Keypoint | undefined, b: Keypoint | undefined): Keypoint | undefined`
  - `function angleOfLine(a: Point, b: Point): number` (derajat)
  - `function rotationBetween(angleA: number, angleB: number): number` (derajat)
  - `function bendAngle(a: Point, b: Point): number` (derajat)

- [ ] **Step 1: Tulis test**

`lib/pose/geometry.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import {
  getKeypoint, isConfident, betterOf, angleOfLine, rotationBetween, bendAngle,
  type Pose, type Keypoint,
} from './geometry';

function kp(name: string, x: number, y: number, score = 0.9): Keypoint {
  return { name, x, y, score };
}

describe('getKeypoint', () => {
  it('menemukan keypoint berdasarkan nama', () => {
    const pose: Pose = { keypoints: [kp('nose', 1, 2), kp('left_wrist', 3, 4)], score: 0.9 };
    expect(getKeypoint(pose, 'left_wrist')).toEqual(kp('left_wrist', 3, 4));
  });

  it('mengembalikan undefined jika tidak ada', () => {
    const pose: Pose = { keypoints: [], score: 0 };
    expect(getKeypoint(pose, 'nose')).toBeUndefined();
  });
});

describe('isConfident', () => {
  it('true jika score >= ambang (termasuk batas)', () => {
    expect(isConfident(kp('nose', 0, 0, 0.5), 0.5)).toBe(true);
  });

  it('false jika score di bawah ambang atau keypoint undefined', () => {
    expect(isConfident(kp('nose', 0, 0, 0.4), 0.5)).toBe(false);
    expect(isConfident(undefined, 0.5)).toBe(false);
  });
});

describe('betterOf', () => {
  it('memilih keypoint dengan score lebih tinggi', () => {
    const a = kp('left_wrist', 0, 0, 0.3);
    const b = kp('left_wrist', 1, 1, 0.8);
    expect(betterOf(a, b)).toBe(b);
  });

  it('menangani salah satu undefined', () => {
    const a = kp('left_wrist', 0, 0, 0.3);
    expect(betterOf(a, undefined)).toBe(a);
    expect(betterOf(undefined, a)).toBe(a);
    expect(betterOf(undefined, undefined)).toBeUndefined();
  });
});

describe('angleOfLine', () => {
  it('menghitung sudut garis dalam derajat', () => {
    expect(angleOfLine({ x: 0, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(0, 5);
    expect(angleOfLine({ x: 0, y: 0 }, { x: 0, y: 1 })).toBeCloseTo(90, 5);
    expect(angleOfLine({ x: 0, y: 0 }, { x: -1, y: 0 })).toBeCloseTo(180, 5);
  });
});

describe('rotationBetween', () => {
  it('mengembalikan selisih absolut dua sudut', () => {
    expect(rotationBetween(10, 40)).toBeCloseTo(30, 5);
    expect(rotationBetween(40, 10)).toBeCloseTo(30, 5);
  });
});

describe('bendAngle', () => {
  it('0 derajat untuk garis vertikal (tegak, tanpa bungkuk)', () => {
    expect(bendAngle({ x: 0, y: 0 }, { x: 0, y: 10 })).toBeCloseTo(0, 5);
  });

  it('90 derajat untuk garis horizontal (bungkuk penuh)', () => {
    expect(bendAngle({ x: 0, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(90, 5);
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npm test -- geometry`
Expected: FAIL — modul belum ada.

- [ ] **Step 3: Implementasi**

`lib/pose/geometry.ts`:
```ts
import type { Point } from '../workspace/calibration';

export interface Keypoint {
  name: string;
  x: number;
  y: number;
  score: number;
}

export interface Pose {
  keypoints: Keypoint[];
  score: number;
}

export function getKeypoint(pose: Pose, name: string): Keypoint | undefined {
  return pose.keypoints.find((kp) => kp.name === name);
}

export function isConfident(kp: Keypoint | undefined, minScore = 0.5): kp is Keypoint {
  return kp !== undefined && kp.score >= minScore;
}

export function betterOf(
  a: Keypoint | undefined,
  b: Keypoint | undefined,
): Keypoint | undefined {
  if (!a) return b;
  if (!b) return a;
  return a.score >= b.score ? a : b;
}

/**
 * Sudut garis a->b dalam derajat via atan2 (0° = horizontal ke kanan).
 * Tidak dinormalisasi ke rentang tertentu — konsisten dengan pendekatan
 * app.js lama. Formula UNVERIFIED (lihat spec desain Rencana 2).
 */
export function angleOfLine(a: Point, b: Point): number {
  return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
}

/** Selisih absolut dua sudut dalam derajat, tanpa normalisasi mod-360. */
export function rotationBetween(angleA: number, angleB: number): number {
  return Math.abs(angleA - angleB);
}

/** Deviasi garis a->b dari vertikal (90°), dalam derajat. */
export function bendAngle(a: Point, b: Point): number {
  return Math.abs(90 - Math.abs(angleOfLine(a, b)));
}
```

- [ ] **Step 4: Jalankan test, pastikan lolos**

Run: `npm test -- geometry`
Expected: PASS, 9 test.

- [ ] **Step 5: Commit**

```bash
git add lib/pose/geometry.ts lib/pose/geometry.test.ts
git commit -m "feat: geometri pose murni (keypoint, sudut, jarak)"
```

---

### Task 3: `lib/pose/step-counter.ts` — penghitung langkah murni

**Files:**
- Create: `lib/pose/step-counter.ts`
- Test: `lib/pose/step-counter.test.ts`

**Interfaces:**
- Consumes: —
- Produces: `class StepCounter` dengan `constructor(minPeakCm?: number)`, `update(separationCm: number): number`, `reset(): void`.

- [ ] **Step 1: Tulis test**

`lib/pose/step-counter.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { StepCounter } from './step-counter';

describe('StepCounter', () => {
  it('menghitung satu langkah per puncak separasi di atas ambang', () => {
    const sc = new StepCounter(15);
    const seq = [5, 10, 20, 15, 5, 10, 22, 18, 5];
    let last = 0;
    for (const v of seq) last = sc.update(v);
    expect(last).toBe(2);
  });

  it('tidak menghitung puncak di bawah ambang minimum', () => {
    const sc = new StepCounter(15);
    const seq = [5, 8, 10, 7, 5];
    let last = 0;
    for (const v of seq) last = sc.update(v);
    expect(last).toBe(0);
  });

  it('reset() mengembalikan hitungan ke nol', () => {
    const sc = new StepCounter(15);
    for (const v of [5, 10, 20, 15]) sc.update(v);
    expect(sc.update(15)).toBe(1);
    sc.reset();
    expect(sc.update(5)).toBe(0);
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npm test -- step-counter`
Expected: FAIL — modul belum ada.

- [ ] **Step 3: Implementasi**

`lib/pose/step-counter.ts`:
```ts
/**
 * Menghitung langkah dari jarak antar-pergelangan kaki (cm) yang berubah
 * antar-frame: satu "langkah" = satu puncak separasi di atas ambang minimum,
 * diikuti penurunan. Pendeteksi puncak sederhana, bukan model gait
 * biomekanik — formula UNVERIFIED (lihat spec desain Rencana 2).
 */
export class StepCounter {
  private steps = 0;
  private lastSeparationCm = 0;
  private rising = true;
  private readonly minPeakCm: number;

  constructor(minPeakCm = 15) {
    this.minPeakCm = minPeakCm;
  }

  update(separationCm: number): number {
    if (
      this.rising &&
      separationCm < this.lastSeparationCm &&
      this.lastSeparationCm >= this.minPeakCm
    ) {
      this.steps += 1;
      this.rising = false;
    } else if (!this.rising && separationCm > this.lastSeparationCm) {
      this.rising = true;
    }
    this.lastSeparationCm = separationCm;
    return this.steps;
  }

  reset(): void {
    this.steps = 0;
    this.lastSeparationCm = 0;
    this.rising = true;
  }
}
```

- [ ] **Step 4: Jalankan test, pastikan lolos**

Run: `npm test -- step-counter`
Expected: PASS, 3 test.

- [ ] **Step 5: Commit**

```bash
git add lib/pose/step-counter.ts lib/pose/step-counter.test.ts
git commit -m "feat: penghitung langkah murni berbasis deteksi puncak"
```

---

### Task 4: `lib/ergonomics/compute.ts` — FrameComputer

**Files:**
- Create: `lib/ergonomics/compute.ts`
- Test: `lib/ergonomics/compute.test.ts`

**Interfaces:**
- Consumes: `ParamCode` dari `./parameters`; `Pose`, `getKeypoint`, `isConfident`, `betterOf`, `angleOfLine`, `rotationBetween`, `bendAngle` dari `../pose/geometry`; `StepCounter` dari `../pose/step-counter`; `Calibration`, `pixelDistance`, `pxToCm` dari `../workspace/calibration`; `Zone`, `zoneAt`, `centerOf` dari `../workspace/zones`; `PhaseTracker`, `Phase` dari `../workspace/phase`.
- Produces:
  - `interface FrameInput { pose: Pose; zones: Zone[]; calibration: Calibration }`
  - `interface ComputedFrame { phase: Phase; values: Partial<Record<ParamCode, number>> }`
  - `class FrameComputer` dengan `processFrame(input: FrameInput): ComputedFrame`.

Pemetaan zona → parameter (dari spec desain, tabel zona kerja Rencana 1):
`part_bin` → H1, H2, F1, F2 · `assembly` → H4, H5, B1, B2 · `tool` → H6, H7, H8, F3, F4.
Parameter hanya dihitung/muncul di `values` saat `phase` sesuai zonanya.

- [ ] **Step 1: Tulis test**

`lib/ergonomics/compute.test.ts`:
```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { FrameComputer } from './compute';
import type { Pose, Keypoint } from '../pose/geometry';
import type { Zone } from '../workspace/zones';
import type { Calibration } from '../workspace/calibration';

function kp(name: string, x: number, y: number, score = 0.9): Keypoint {
  return { name, x, y, score };
}

function makePose(overrides: Partial<Record<string, [number, number]>> = {}): Pose {
  const base: Record<string, [number, number]> = {
    left_shoulder: [40, 50], right_shoulder: [60, 50],
    left_hip: [42, 100], right_hip: [58, 100],
    left_wrist: [30, 80], right_wrist: [70, 80],
    left_ankle: [40, 200], right_ankle: [60, 200],
    ...overrides,
  };
  const keypoints = Object.entries(base).map(([name, [x, y]]) => kp(name, x, y));
  return { keypoints, score: 0.9 };
}

const calibration: Calibration = { pxPerCm: 10 };

const zones: Zone[] = [
  { kind: 'part_bin', rect: { x: 0, y: 60, w: 40, h: 40 } },
  { kind: 'assembly', rect: { x: 20, y: 90, w: 40, h: 20 } },
  { kind: 'tool', rect: { x: 200, y: 60, w: 40, h: 40 } },
];

describe('FrameComputer', () => {
  let fc: FrameComputer;
  beforeEach(() => { fc = new FrameComputer(); });

  it('idle dan tanpa nilai saat pergelangan tidak di zona mana pun', () => {
    const pose = makePose({ left_wrist: [500, 500], right_wrist: [500, 500] });
    const result = fc.processFrame({ pose, zones, calibration });
    expect(result.phase).toBe('idle');
    expect(result.values).toEqual({});
  });

  it('menghitung H1/H2/F2 (bukan H4) setelah 3 frame di part_bin', () => {
    const pose = makePose();
    fc.processFrame({ pose, zones, calibration });
    fc.processFrame({ pose, zones, calibration });
    const result = fc.processFrame({ pose, zones, calibration });
    expect(result.phase).toBe('picking_part');
    expect(result.values.H1).toBeGreaterThan(0);
    expect(result.values.H2).toBeGreaterThan(0);
    expect(result.values.F2).toBeDefined();
    expect(result.values.H4).toBeUndefined();
  });

  it('menghitung B1/B2/H4/H5 setelah 3 frame di assembly', () => {
    const pose = makePose({ left_wrist: [35, 95], right_wrist: [35, 95] });
    fc.processFrame({ pose, zones, calibration });
    fc.processFrame({ pose, zones, calibration });
    const result = fc.processFrame({ pose, zones, calibration });
    expect(result.phase).toBe('assembling');
    expect(result.values.B1).toBeDefined();
    expect(result.values.B2).toBeDefined();
    expect(result.values.H4).toBeGreaterThan(0);
    expect(result.values.H5).toBeGreaterThan(0);
  });

  it('menghitung H6/H7/H8/F4 (bukan H1) setelah 3 frame di tool', () => {
    const pose = makePose({ left_wrist: [210, 80], right_wrist: [210, 80] });
    fc.processFrame({ pose, zones, calibration });
    fc.processFrame({ pose, zones, calibration });
    const result = fc.processFrame({ pose, zones, calibration });
    expect(result.phase).toBe('picking_tool');
    expect(result.values.H6).toBeGreaterThan(0);
    expect(result.values.H7).toBeGreaterThan(0);
    expect(result.values.H8).toBeGreaterThan(0);
    expect(result.values.F4).toBeDefined();
    expect(result.values.H1).toBeUndefined();
  });

  it('mereset hitungan F1 saat keluar-masuk ulang fase picking_part', () => {
    const partPose = makePose();
    const idlePose = makePose({ left_wrist: [500, 500], right_wrist: [500, 500] });

    fc.processFrame({ pose: partPose, zones, calibration });
    fc.processFrame({ pose: partPose, zones, calibration });
    fc.processFrame({ pose: partPose, zones, calibration });

    const wideStance = makePose({ left_wrist: [30, 80], left_ankle: [0, 200], right_ankle: [200, 200] });
    const narrowStance = makePose({ left_wrist: [30, 80], left_ankle: [90, 200], right_ankle: [110, 200] });
    fc.processFrame({ pose: wideStance, zones, calibration });
    const afterStep = fc.processFrame({ pose: narrowStance, zones, calibration });
    expect(afterStep.values.F1).toBe(1);

    fc.processFrame({ pose: idlePose, zones, calibration });
    fc.processFrame({ pose: idlePose, zones, calibration });
    fc.processFrame({ pose: idlePose, zones, calibration });
    fc.processFrame({ pose: partPose, zones, calibration });
    fc.processFrame({ pose: partPose, zones, calibration });
    const afterReentry = fc.processFrame({ pose: partPose, zones, calibration });
    expect(afterReentry.values.F1).toBe(0);
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npm test -- compute`
Expected: FAIL — modul belum ada.

- [ ] **Step 3: Implementasi**

`lib/ergonomics/compute.ts`:
```ts
import type { ParamCode } from './parameters';
import type { Pose } from '../pose/geometry';
import {
  getKeypoint, isConfident, betterOf, angleOfLine, rotationBetween, bendAngle,
} from '../pose/geometry';
import { StepCounter } from '../pose/step-counter';
import type { Calibration } from '../workspace/calibration';
import { pixelDistance, pxToCm } from '../workspace/calibration';
import type { Zone } from '../workspace/zones';
import { zoneAt, centerOf } from '../workspace/zones';
import { PhaseTracker, type Phase } from '../workspace/phase';

export interface FrameInput {
  pose: Pose;
  zones: Zone[];
  calibration: Calibration;
}

export interface ComputedFrame {
  phase: Phase;
  values: Partial<Record<ParamCode, number>>;
}

const MIN_SCORE = 0.5;
const ZONE_MARGIN = 20;

/**
 * Menghubungkan satu frame pose + zona + kalibrasi menjadi nilai parameter
 * ergonomi. Stateful (melacak fase & langkah antar-frame) tapi murni: tidak
 * menyentuh DOM/kamera — pola yang sama seperti PhaseTracker Rencana 1.
 *
 * Formula tiap parameter UNVERIFIED (lihat spec desain, bagian "Formula
 * juga belum tervalidasi") — asumsi masuk akal, bukan kebenaran tervalidasi.
 *
 * Pemetaan zona -> parameter mengikuti tabel zona kerja Rencana 1:
 * part_bin -> H1,H2,F1,F2 · assembly -> H4,H5,B1,B2 · tool -> H6,H7,H8,F3,F4.
 */
export class FrameComputer {
  private phaseTracker = new PhaseTracker();
  private partSteps = new StepCounter();
  private toolSteps = new StepCounter();
  private currentPhase: Phase = 'idle';

  processFrame(input: FrameInput): ComputedFrame {
    const { pose, zones, calibration } = input;

    const leftWrist = getKeypoint(pose, 'left_wrist');
    const rightWrist = getKeypoint(pose, 'right_wrist');
    const wrist = betterOf(leftWrist, rightWrist);

    const leftAnkle = getKeypoint(pose, 'left_ankle');
    const rightAnkle = getKeypoint(pose, 'right_ankle');
    const ankle = betterOf(leftAnkle, rightAnkle);

    const leftShoulder = getKeypoint(pose, 'left_shoulder');
    const rightShoulder = getKeypoint(pose, 'right_shoulder');
    const leftHip = getKeypoint(pose, 'left_hip');
    const rightHip = getKeypoint(pose, 'right_hip');

    const zoneKind = isConfident(wrist, MIN_SCORE) ? zoneAt(wrist, zones, ZONE_MARGIN) : null;
    const phase = this.phaseTracker.update(zoneKind);

    if (phase !== this.currentPhase) {
      if (phase === 'picking_part') this.partSteps.reset();
      if (phase === 'picking_tool') this.toolSteps.reset();
      this.currentPhase = phase;
    }

    const values: Partial<Record<ParamCode, number>> = {};

    if (phase === 'picking_part') {
      const partBin = zones.find((z) => z.kind === 'part_bin');
      if (partBin && isConfident(wrist, MIN_SCORE)) {
        values.H1 = pxToCm(pixelDistance(wrist, centerOf(partBin.rect)), calibration);
      }
      if (isConfident(wrist, MIN_SCORE) && isConfident(ankle, MIN_SCORE)) {
        values.H2 = pxToCm(Math.abs(ankle.y - wrist.y), calibration);
      }
      if (isConfident(leftAnkle, MIN_SCORE) && isConfident(rightAnkle, MIN_SCORE)) {
        const sepCm = pxToCm(pixelDistance(leftAnkle, rightAnkle), calibration);
        values.F1 = this.partSteps.update(sepCm);
      }
      if (isConfident(leftShoulder, MIN_SCORE) && isConfident(rightShoulder, MIN_SCORE)) {
        values.F2 = angleOfLine(leftShoulder, rightShoulder);
      }
    }

    if (phase === 'assembling') {
      const assembly = zones.find((z) => z.kind === 'assembly');
      if (assembly && isConfident(ankle, MIN_SCORE)) {
        values.H4 = pxToCm(pixelDistance(ankle, centerOf(assembly.rect)), calibration);
      }
      if (isConfident(wrist, MIN_SCORE) && isConfident(ankle, MIN_SCORE)) {
        values.H5 = pxToCm(Math.abs(ankle.y - wrist.y), calibration);
      }
      if (
        isConfident(leftShoulder, MIN_SCORE) && isConfident(rightShoulder, MIN_SCORE) &&
        isConfident(leftHip, MIN_SCORE) && isConfident(rightHip, MIN_SCORE)
      ) {
        const shoulderAngle = angleOfLine(leftShoulder, rightShoulder);
        const hipAngle = angleOfLine(leftHip, rightHip);
        values.B1 = rotationBetween(shoulderAngle, hipAngle);
      }
      if (isConfident(leftShoulder, MIN_SCORE) && isConfident(leftHip, MIN_SCORE)) {
        values.B2 = bendAngle(leftShoulder, leftHip);
      }
    }

    if (phase === 'picking_tool') {
      const tool = zones.find((z) => z.kind === 'tool');
      const assembly = zones.find((z) => z.kind === 'assembly');
      if (tool && isConfident(wrist, MIN_SCORE)) {
        values.H6 = pxToCm(pixelDistance(wrist, centerOf(tool.rect)), calibration);
      }
      if (isConfident(wrist, MIN_SCORE) && isConfident(ankle, MIN_SCORE)) {
        values.H7 = pxToCm(Math.abs(ankle.y - wrist.y), calibration);
      }
      if (tool && assembly) {
        values.H8 = pxToCm(pixelDistance(centerOf(tool.rect), centerOf(assembly.rect)), calibration);
      }
      if (isConfident(leftAnkle, MIN_SCORE) && isConfident(rightAnkle, MIN_SCORE)) {
        const sepCm = pxToCm(pixelDistance(leftAnkle, rightAnkle), calibration);
        values.F3 = this.toolSteps.update(sepCm);
      }
      if (isConfident(leftShoulder, MIN_SCORE) && isConfident(rightShoulder, MIN_SCORE)) {
        values.F4 = angleOfLine(leftShoulder, rightShoulder);
      }
    }

    return { phase, values };
  }
}
```

- [ ] **Step 4: Jalankan test, pastikan lolos**

Run: `npm test -- compute`
Expected: PASS, 5 test.

- [ ] **Step 5: Commit**

```bash
git add lib/ergonomics/compute.ts lib/ergonomics/compute.test.ts
git commit -m "feat: FrameComputer - pose+zona+fase+kalibrasi -> 13 parameter"
```

---

### Task 5: `lib/ergonomics/finalize.ts` — gabungkan statistik sesi + manual

**Files:**
- Create: `lib/ergonomics/finalize.ts`
- Test: `lib/ergonomics/finalize.test.ts`

**Interfaces:**
- Consumes: `PARAM_CODES`, `ParamCode` dari `./parameters`; `scoreParam`, `maxPoints`, `riskLevelForPoints`, `ParamScore`, `RiskLevel` dari `./scoring`; `RunningStats` dari `./aggregate`.
- Produces:
  - `interface ManualParamValues { H3: number; H9: number; E1: boolean; E2: 0 | 1 | 2 }`
  - `interface FinalizedAssessment { params: ParamScore[]; totalScore: number; maxScore: number; riskLevel: RiskLevel }`
  - `function finalizeAssessment(computedStats: Partial<Record<ParamCode, RunningStats>>, manual: ManualParamValues): FinalizedAssessment`

- [ ] **Step 1: Tulis test**

`lib/ergonomics/finalize.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { finalizeAssessment } from './finalize';
import { maxPoints } from './scoring';
import type { RunningStats } from './aggregate';

function stats(p95: number): RunningStats {
  return { count: 100, min: 0, max: p95, mean: p95 / 2, p95 };
}

describe('finalizeAssessment', () => {
  it('menggabungkan computed (p95) dan manual menjadi 6 ParamScore', () => {
    const result = finalizeAssessment(
      { H1: stats(40), H2: stats(80) },
      { H3: 90, H9: 0, E1: false, E2: 0 },
    );
    expect(result.params).toHaveLength(6);
    expect(result.maxScore).toBe(maxPoints());
    expect(result.totalScore).toBeGreaterThanOrEqual(0);
  });

  it('E1 true dikonversi menjadi 1 sebelum discoring', () => {
    const withTrue = finalizeAssessment({}, { H3: 0, H9: 0, E1: true, E2: 0 });
    const withFalse = finalizeAssessment({}, { H3: 0, H9: 0, E1: false, E2: 0 });
    expect(withTrue.params.find((p) => p.code === 'E1')!.value).toBe(1);
    expect(withFalse.params.find((p) => p.code === 'E1')!.value).toBe(0);
  });

  it('riskLevel konsisten dengan riskLevelForPoints(totalScore)', () => {
    const result = finalizeAssessment({}, { H3: 999, H9: 999, E1: true, E2: 2 });
    expect(result.riskLevel).toBe('High Risk');
  });

  it('parameter computed yang tidak ada statistiknya tidak ikut di params', () => {
    const result = finalizeAssessment({ H1: stats(10) }, { H3: 0, H9: 0, E1: false, E2: 0 });
    const codes = result.params.map((p) => p.code);
    expect(codes).toContain('H1');
    expect(codes).not.toContain('H2');
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npm test -- finalize`
Expected: FAIL — modul belum ada.

- [ ] **Step 3: Implementasi**

`lib/ergonomics/finalize.ts`:
```ts
import { PARAM_CODES, type ParamCode } from './parameters';
import { scoreParam, maxPoints, riskLevelForPoints, type ParamScore, type RiskLevel } from './scoring';
import type { RunningStats } from './aggregate';

export interface ManualParamValues {
  H3: number;
  H9: number;
  E1: boolean;
  E2: 0 | 1 | 2;
}

export interface FinalizedAssessment {
  params: ParamScore[];
  totalScore: number;
  maxScore: number;
  riskLevel: RiskLevel;
}

/**
 * Menggabungkan statistik agregasi parameter computed (nilai p95) dengan
 * nilai parameter manual menjadi skor akhir. Murni — tidak menyentuh kamera
 * atau database.
 */
export function finalizeAssessment(
  computedStats: Partial<Record<ParamCode, RunningStats>>,
  manual: ManualParamValues,
): FinalizedAssessment {
  const params: ParamScore[] = [];

  for (const code of PARAM_CODES) {
    const stats = computedStats[code];
    if (stats) {
      params.push(scoreParam(code, stats.p95));
    }
  }
  params.push(scoreParam('H3', manual.H3));
  params.push(scoreParam('H9', manual.H9));
  params.push(scoreParam('E1', manual.E1 ? 1 : 0));
  params.push(scoreParam('E2', manual.E2));

  const totalScore = params.reduce((sum, p) => sum + p.points, 0);
  return {
    params,
    totalScore,
    maxScore: maxPoints(),
    riskLevel: riskLevelForPoints(totalScore),
  };
}
```

- [ ] **Step 4: Jalankan test, pastikan lolos**

Run: `npm test -- finalize`
Expected: PASS, 4 test.

- [ ] **Step 5: Commit**

```bash
git add lib/ergonomics/finalize.ts lib/ergonomics/finalize.test.ts
git commit -m "feat: gabungkan statistik agregasi + manual jadi skor akhir"
```

---

### Task 6: Tabel `workspaceConfig` di Dexie

**Files:**
- Create: `lib/db/workspace-schema.ts`
- Modify: `lib/db/repository.ts` (seluruh file — lihat isi lengkap di Step 3)
- Test: `lib/db/workspace-repo.test.ts`

**Interfaces:**
- Consumes: `Zone` dari `../workspace/zones`; `Calibration` dari `../workspace/calibration`.
- Produces:
  - `interface WorkspaceConfig { id?: number; calibration: Calibration; zones: Zone[]; updatedAt: string }`
  - `function saveWorkspaceConfig(calibration: Calibration, zones: Zone[]): Promise<void>`
  - `function getWorkspaceConfig(): Promise<WorkspaceConfig | undefined>`
  - `function clearWorkspaceConfig(): Promise<void>`

**Catatan versioning Dexie:** menambah `version(3)` yang HANYA mendeklarasikan tabel baru (`workspaceConfig`) sudah cukup — Dexie mempertahankan tabel `assessments` dari `version(2)` secara otomatis tanpa perlu dideklarasikan ulang.

- [ ] **Step 1: Tulis test**

`lib/db/workspace-repo.test.ts`:
```ts
import { describe, it, expect, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import {
  saveWorkspaceConfig, getWorkspaceConfig, clearWorkspaceConfig,
} from './repository';
import type { Calibration } from '../workspace/calibration';
import type { Zone } from '../workspace/zones';

const calibration: Calibration = { pxPerCm: 12 };
const zones: Zone[] = [
  { kind: 'part_bin', rect: { x: 0, y: 0, w: 10, h: 10 } },
];

describe('workspace-repo', () => {
  beforeEach(async () => { await clearWorkspaceConfig(); });

  it('menyimpan dan membaca kembali konfigurasi workspace', async () => {
    await saveWorkspaceConfig(calibration, zones);
    const config = await getWorkspaceConfig();
    expect(config?.calibration.pxPerCm).toBe(12);
    expect(config?.zones).toHaveLength(1);
  });

  it('mengembalikan undefined saat belum ada konfigurasi', async () => {
    expect(await getWorkspaceConfig()).toBeUndefined();
  });

  it('menyimpan ulang menimpa konfigurasi lama (profil tunggal)', async () => {
    await saveWorkspaceConfig(calibration, zones);
    await saveWorkspaceConfig({ pxPerCm: 99 }, []);
    const config = await getWorkspaceConfig();
    expect(config?.calibration.pxPerCm).toBe(99);
    expect(config?.zones).toHaveLength(0);
  });

  it('mengosongkan konfigurasi', async () => {
    await saveWorkspaceConfig(calibration, zones);
    await clearWorkspaceConfig();
    expect(await getWorkspaceConfig()).toBeUndefined();
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npm test -- workspace-repo`
Expected: FAIL — `saveWorkspaceConfig` dkk. belum ada.

- [ ] **Step 3: Implementasi**

`lib/db/workspace-schema.ts`:
```ts
import type { Zone } from '../workspace/zones';
import type { Calibration } from '../workspace/calibration';

export interface WorkspaceConfig {
  id?: number;
  calibration: Calibration;
  zones: Zone[];
  updatedAt: string;
}
```

`lib/db/repository.ts` (isi lengkap file — menggantikan yang lama):
```ts
import Dexie, { type Table } from 'dexie';
import type { StoredAssessment } from './schema';
import type { WorkspaceConfig } from './workspace-schema';

export type { StoredAssessment } from './schema';
export type { WorkspaceConfig } from './workspace-schema';

export class ErgoDB extends Dexie {
  assessments!: Table<StoredAssessment, number>;
  workspaceConfig!: Table<WorkspaceConfig, number>;

  constructor() {
    super('ergonomi_assessment_db');
    // Mulai dari version 2: nama database sama dengan app vanilla-JS lama
    // (yang pakai IndexedDB mentah di versi 1 dengan skema berbeda), agar
    // Dexie tidak mencoba merekonsiliasi skema lama yang tidak kompatibel.
    this.version(2).stores({
      assessments: '++id, operatorId, timestamp, riskLevel',
    });
    // version 3: tambah tabel workspaceConfig (Rencana 2). Tabel
    // `assessments` tidak perlu dideklarasikan ulang — Dexie
    // mempertahankannya otomatis dari version(2).
    this.version(3).stores({
      workspaceConfig: 'id',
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

const ACTIVE_WORKSPACE_ID = 1;

export async function saveWorkspaceConfig(
  calibration: WorkspaceConfig['calibration'],
  zones: WorkspaceConfig['zones'],
): Promise<void> {
  await db.workspaceConfig.put({
    id: ACTIVE_WORKSPACE_ID,
    calibration,
    zones,
    updatedAt: new Date().toISOString(),
  });
}

export async function getWorkspaceConfig(): Promise<WorkspaceConfig | undefined> {
  return db.workspaceConfig.get(ACTIVE_WORKSPACE_ID);
}

export async function clearWorkspaceConfig(): Promise<void> {
  await db.workspaceConfig.clear();
}
```

- [ ] **Step 4: Jalankan test, pastikan lolos**

Run: `npm test -- workspace-repo`
Expected: PASS, 4 test.

- [ ] **Step 5: Jalankan seluruh suite (pastikan test `repository.test.ts` lama masih lolos)**

Run: `npm test`
Expected: semua test PASS (termasuk 4 test `repository.test.ts` dari Rencana 1, tidak terpengaruh penambahan tabel baru).

- [ ] **Step 6: Commit**

```bash
git add lib/db/workspace-schema.ts lib/db/repository.ts lib/db/workspace-repo.test.ts
git commit -m "feat: tabel workspaceConfig (kalibrasi+zona, profil tunggal)"
```

---

### Task 7: `store/assessment-store.ts` — Zustand

**Files:**
- Create: `store/assessment-store.ts`
- Test: `store/assessment-store.test.ts`

**Interfaces:**
- Consumes: `ParamCode` dari `../lib/ergonomics/parameters`; `ParamScore` dari `../lib/ergonomics/scoring`; `Phase` dari `../lib/workspace/phase`.
- Produces:
  - `interface OperatorInfo { operatorId: string; operatorName: string; department: string; taskDesc: string }`
  - `type SessionStatus = 'idle' | 'running' | 'paused' | 'stopped'`
  - `const useAssessmentStore` (Zustand hook) dengan state `operator`, `status`, `phase`, `liveScores`, `manualInputs`, `startedAt`, `cameraError`, dan actions `setOperator`, `setStatus`, `setPhase`, `updateLiveScore`, `setManualInput`, `setCameraError`, `reset`.

- [ ] **Step 1: Tulis test**

`store/assessment-store.test.ts`:
```ts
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
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npm test -- assessment-store`
Expected: FAIL — modul belum ada.

- [ ] **Step 3: Implementasi**

`store/assessment-store.ts`:
```ts
import { create } from 'zustand';
import type { ParamCode } from '../lib/ergonomics/parameters';
import type { ParamScore } from '../lib/ergonomics/scoring';
import type { Phase } from '../lib/workspace/phase';

export interface OperatorInfo {
  operatorId: string;
  operatorName: string;
  department: string;
  taskDesc: string;
}

export type SessionStatus = 'idle' | 'running' | 'paused' | 'stopped';

export interface ManualInputsState {
  H3: number | null;
  H9: number | null;
  E1: boolean | null;
  E2: 0 | 1 | 2 | null;
}

interface AssessmentState {
  operator: OperatorInfo | null;
  status: SessionStatus;
  phase: Phase;
  liveScores: Partial<Record<ParamCode, ParamScore>>;
  manualInputs: ManualInputsState;
  startedAt: number | null;
  cameraError: string | null;

  setOperator: (operator: OperatorInfo) => void;
  setStatus: (status: SessionStatus) => void;
  setPhase: (phase: Phase) => void;
  updateLiveScore: (code: ParamCode, score: ParamScore) => void;
  setManualInput: <K extends keyof ManualInputsState>(key: K, value: ManualInputsState[K]) => void;
  setCameraError: (error: string | null) => void;
  reset: () => void;
}

const initialManualInputs: ManualInputsState = { H3: null, H9: null, E1: null, E2: null };

export const useAssessmentStore = create<AssessmentState>()((set) => ({
  operator: null,
  status: 'idle',
  phase: 'idle',
  liveScores: {},
  manualInputs: initialManualInputs,
  startedAt: null,
  cameraError: null,

  setOperator: (operator) => set({ operator }),
  setStatus: (status) =>
    set((state) => ({
      status,
      startedAt: status === 'running' && state.startedAt === null ? Date.now() : state.startedAt,
    })),
  setPhase: (phase) => set({ phase }),
  updateLiveScore: (code, score) =>
    set((state) => ({ liveScores: { ...state.liveScores, [code]: score } })),
  setManualInput: (key, value) =>
    set((state) => ({ manualInputs: { ...state.manualInputs, [key]: value } })),
  setCameraError: (error) => set({ cameraError: error }),
  reset: () =>
    set({
      status: 'idle',
      phase: 'idle',
      liveScores: {},
      manualInputs: initialManualInputs,
      startedAt: null,
      cameraError: null,
    }),
}));
```

- [ ] **Step 4: Jalankan test, pastikan lolos**

Run: `npm test -- assessment-store`
Expected: PASS, 4 test.

- [ ] **Step 5: Commit**

```bash
git add store/assessment-store.ts store/assessment-store.test.ts
git commit -m "feat: Zustand store untuk sesi asesmen berjalan"
```

---

### Task 8: `lib/pose/detector.ts` — wrapper MoveNet

**Files:**
- Create: `lib/pose/detector.ts`
- Modify: `package.json` (dependencies baru)

**Interfaces:**
- Consumes: `Pose` dari `./geometry`.
- Produces: `function loadDetector(): Promise<poseDetection.PoseDetector>`, `function detectPose(detector: poseDetection.PoseDetector, video: HTMLVideoElement): Promise<Pose | null>`.

**Catatan verifikasi:** modul ini TIDAK di-TDD — MoveNet butuh WebGL/kamera sungguhan yang tidak ada di lingkungan test Vitest+jsdom. Verifikasi otomatis yang tersedia hanya type-check; verifikasi *runtime* menyusul di Task 12 saat halaman `/assessment` benar-benar memakainya di browser.

- [ ] **Step 1: Pasang dependensi**

Run: `npm install @tensorflow-models/pose-detection @tensorflow/tfjs-core @tensorflow/tfjs-converter @tensorflow/tfjs-backend-webgl`
Expected: selesai tanpa error; empat paket baru masuk `dependencies` di `package.json`.

- [ ] **Step 2: Implementasi**

`lib/pose/detector.ts`:
```ts
'use client';

import * as poseDetection from '@tensorflow-models/pose-detection';
import '@tensorflow/tfjs-backend-webgl';
import type { Pose } from './geometry';

let detectorPromise: Promise<poseDetection.PoseDetector> | null = null;

/**
 * Memuat model MoveNet SinglePose Lightning (npm, bukan CDN — lihat spec
 * induk soal alasan npm dipilih). Hasilnya di-cache; kegagalan memuat
 * membersihkan cache supaya percobaan berikutnya bisa retry, bukan
 * mengembalikan promise yang sudah gagal selamanya.
 */
export function loadDetector(): Promise<poseDetection.PoseDetector> {
  if (!detectorPromise) {
    detectorPromise = poseDetection
      .createDetector(poseDetection.SupportedModels.MoveNet, {
        modelType: poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING,
      })
      .catch((err) => {
        detectorPromise = null;
        throw err;
      });
  }
  return detectorPromise;
}

export async function detectPose(
  detector: poseDetection.PoseDetector,
  video: HTMLVideoElement,
): Promise<Pose | null> {
  const poses = await detector.estimatePoses(video);
  if (poses.length === 0) return null;
  const [pose] = poses;
  return {
    score: pose.score ?? 0,
    keypoints: pose.keypoints.map((kp) => ({
      name: kp.name ?? '',
      x: kp.x,
      y: kp.y,
      score: kp.score ?? 0,
    })),
  };
}
```

- [ ] **Step 3: Verifikasi type-check**

Run: `npx tsc --noEmit`
Expected: tidak ada error terkait `lib/pose/detector.ts`.

- [ ] **Step 4: Commit**

```bash
git add lib/pose/detector.ts package.json package-lock.json
git commit -m "feat: wrapper MoveNet SinglePose Lightning (npm, bukan CDN)"
```

---

### Task 9: `hooks/usePoseAssessment.ts` — mesin asesmen

**Files:**
- Create: `hooks/usePoseAssessment.ts`

**Interfaces:**
- Consumes: `loadDetector`, `detectPose` dari `../lib/pose/detector`; `Pose` dari `../lib/pose/geometry`; `FrameComputer` dari `../lib/ergonomics/compute`; `ValueAggregator` dari `../lib/ergonomics/aggregate`; `finalizeAssessment`, `ManualParamValues` dari `../lib/ergonomics/finalize`; `PARAM_CODES`, `ParamCode` dari `../lib/ergonomics/parameters`; `scoreParam` dari `../lib/ergonomics/scoring`; `saveAssessment` dari `../lib/db/repository`; `WorkspaceConfig` dari `../lib/db/workspace-schema`; `useAssessmentStore` dari `../store/assessment-store`.
- Produces: `function usePoseAssessment(workspace: WorkspaceConfig): { videoRef, canvasRef, start, pause, resume, stop }` — `start(): Promise<void>`, `pause(): void`, `resume(): void`, `stop(manual: ManualParamValues): Promise<number>` (mengembalikan id asesmen tersimpan).

**Catatan verifikasi:** hook ini TIDAK di-TDD (butuh `getUserMedia`, `requestAnimationFrame`, kamera sungguhan). Diverifikasi manual di Task 12/13 lewat Browser preview.

- [ ] **Step 1: Implementasi**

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

const SKELETON_CONNECTIONS: [string, string][] = [
  ['left_shoulder', 'right_shoulder'],
  ['left_shoulder', 'left_elbow'], ['left_elbow', 'left_wrist'],
  ['right_shoulder', 'right_elbow'], ['right_elbow', 'right_wrist'],
  ['left_shoulder', 'left_hip'], ['right_shoulder', 'right_hip'], ['left_hip', 'right_hip'],
  ['left_hip', 'left_knee'], ['left_knee', 'left_ankle'],
  ['right_hip', 'right_knee'], ['right_knee', 'right_ankle'],
];

/** Menggambar overlay skeleton, diskalakan ke resolusi video asli (bukan
 * ukuran CSS) — perbaikan temuan #7. CSS pada elemen canvas (lihat halaman
 * pemanggil) yang membuatnya tampil sejajar dengan video di layar. */
function drawOverlay(canvas: HTMLCanvasElement, video: HTMLVideoElement, pose: Pose): void {
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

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
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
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
        if (canvasRef.current) drawOverlay(canvasRef.current, videoRef.current, pose);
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
    },
    [],
  );

  return { videoRef, canvasRef, start, pause, resume, stop };
}
```

- [ ] **Step 2: Verifikasi type-check**

Run: `npx tsc --noEmit`
Expected: tidak ada error terkait `hooks/usePoseAssessment.ts`.

- [ ] **Step 3: Commit**

```bash
git add hooks/usePoseAssessment.ts
git commit -m "feat: hook usePoseAssessment - mesin kamera+loop+compute+store"
```

---

### Task 10: Halaman `/setup`

**Files:**
- Create: `app/setup/page.tsx`

**Interfaces:**
- Consumes: `useAssessmentStore` dari `@/store/assessment-store`; `getWorkspaceConfig` dari `@/lib/db/repository`.
- Produces: halaman React di rute `/setup`.

**Catatan verifikasi:** halaman ini TIDAK di-TDD — diverifikasi manual lewat Browser preview (Step 3).

- [ ] **Step 1: Implementasi**

`app/setup/page.tsx`:
```tsx
'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAssessmentStore } from '@/store/assessment-store';
import { getWorkspaceConfig } from '@/lib/db/repository';

export default function SetupPage() {
  const router = useRouter();
  const setOperator = useAssessmentStore((s) => s.setOperator);
  const [operatorId, setOperatorId] = useState('');
  const [operatorName, setOperatorName] = useState('');
  const [department, setDepartment] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [hasWorkspace, setHasWorkspace] = useState<boolean | null>(null);

  useEffect(() => {
    getWorkspaceConfig().then((config) => setHasWorkspace(config !== undefined));
  }, []);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!operatorId || !operatorName) return;
    setOperator({ operatorId, operatorName, department, taskDesc });
    router.push(hasWorkspace ? '/assessment' : '/calibration');
  }

  return (
    <main className="min-h-screen bg-slate-900 text-white p-6 flex flex-col items-center justify-center">
      <form onSubmit={handleSubmit} className="w-full max-w-md space-y-4 bg-slate-800 p-8 rounded-lg">
        <h1 className="text-2xl font-bold">Data Operator</h1>
        <div>
          <label className="block text-sm mb-1" htmlFor="operatorId">ID Operator</label>
          <input
            id="operatorId"
            className="w-full p-3 rounded bg-slate-700 text-lg"
            value={operatorId}
            onChange={(e) => setOperatorId(e.target.value)}
            required
          />
        </div>
        <div>
          <label className="block text-sm mb-1" htmlFor="operatorName">Nama Operator</label>
          <input
            id="operatorName"
            className="w-full p-3 rounded bg-slate-700 text-lg"
            value={operatorName}
            onChange={(e) => setOperatorName(e.target.value)}
            required
          />
        </div>
        <div>
          <label className="block text-sm mb-1" htmlFor="department">Departemen</label>
          <input
            id="department"
            className="w-full p-3 rounded bg-slate-700 text-lg"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
          />
        </div>
        <div>
          <label className="block text-sm mb-1" htmlFor="taskDesc">Deskripsi Tugas</label>
          <textarea
            id="taskDesc"
            className="w-full p-3 rounded bg-slate-700"
            value={taskDesc}
            onChange={(e) => setTaskDesc(e.target.value)}
          />
        </div>
        <button
          type="submit"
          className="w-full py-4 bg-blue-600 hover:bg-blue-700 rounded-lg text-lg font-semibold"
        >
          {hasWorkspace === false ? 'Lanjut ke Kalibrasi' : 'Mulai Asesmen'}
        </button>
        {hasWorkspace && (
          <button
            type="button"
            className="w-full py-2 text-sm text-slate-400 hover:text-white"
            onClick={() => router.push('/calibration')}
          >
            Kalibrasi Ulang
          </button>
        )}
      </form>
    </main>
  );
}
```

- [ ] **Step 2: Verifikasi type-check**

Run: `npx tsc --noEmit`
Expected: tidak ada error.

- [ ] **Step 3: Verifikasi manual lewat browser**

Run: `npm run dev`, buka `http://localhost:3000/setup` (atau port yang ditampilkan).
Expected:
- Form tampil dengan 4 field.
- Isi ID + Nama, submit dengan database kosong (belum ada `workspaceConfig`) → redirect ke `/calibration`.
- Tombol "Kalibrasi Ulang" TIDAK tampil saat `workspaceConfig` belum ada.

- [ ] **Step 4: Commit**

```bash
git add app/setup/page.tsx
git commit -m "feat: halaman setup - form operator + deteksi workspace config"
```

---

### Task 11: Halaman `/calibration`

**Files:**
- Create: `app/calibration/page.tsx`

**Interfaces:**
- Consumes: `calibrate`, `Point` dari `@/lib/workspace/calibration`; `saveWorkspaceConfig`, `getWorkspaceConfig` dari `@/lib/db/repository`.
- Produces: halaman React di rute `/calibration`.

**Catatan verifikasi:** TIDAK di-TDD — diverifikasi manual (Step 3).

- [ ] **Step 1: Implementasi**

`app/calibration/page.tsx`:
```tsx
'use client';

import { useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { calibrate, type Point } from '@/lib/workspace/calibration';
import { saveWorkspaceConfig, getWorkspaceConfig } from '@/lib/db/repository';

export default function CalibrationPage() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [frozen, setFrozen] = useState(false);
  const [points, setPoints] = useState<Point[]>([]);
  const [realCm, setRealCm] = useState('');
  const [error, setError] = useState<string | null>(null);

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

  const freezeFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    setFrozen(true);
    setPoints([]);
  }, []);

  const handleCanvasClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!frozen || points.length >= 2) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const x = (e.clientX - rect.left) * scaleX;
      const y = (e.clientY - rect.top) * scaleY;
      const next = [...points, { x, y }];
      setPoints(next);

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, 2 * Math.PI);
      ctx.fill();
      if (next.length === 2) {
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(next[0].x, next[0].y);
        ctx.lineTo(next[1].x, next[1].y);
        ctx.stroke();
      }
    },
    [frozen, points],
  );

  async function confirmCalibration() {
    const cm = parseFloat(realCm);
    if (points.length !== 2 || !cm || cm <= 0) {
      setError('Klik dua titik dan isi panjang asli (cm) lebih dari nol.');
      return;
    }
    try {
      const calibration = calibrate(points[0], points[1], cm);
      const existing = await getWorkspaceConfig();
      await saveWorkspaceConfig(calibration, existing?.zones ?? []);
      router.push('/zones');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kalibrasi gagal.');
    }
  }

  return (
    <main className="min-h-screen bg-slate-900 text-white p-6 flex flex-col items-center gap-4">
      <h1 className="text-2xl font-bold">Kalibrasi Kamera</h1>
      <p className="text-slate-300 max-w-lg text-center">
        Tunjukkan benda berukuran pasti (mis. penggaris) ke kamera, bekukan frame,
        lalu klik dua titik di ujung-ujung benda tersebut.
      </p>

      {error && (
        <div className="w-full max-w-2xl bg-red-900/50 border border-red-700 rounded-lg p-4 flex items-center justify-between">
          <span>&#9888; {error}</span>
          <button onClick={startCamera} className="px-4 py-2 bg-red-700 rounded">Coba Lagi</button>
        </div>
      )}

      <div className="relative">
        <video ref={videoRef} className={frozen ? 'hidden' : 'max-w-2xl rounded-lg'} autoPlay playsInline muted />
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          className={frozen ? 'max-w-2xl rounded-lg cursor-crosshair' : 'hidden'}
        />
      </div>

      <div className="flex gap-3">
        {!frozen && (
          <>
            <button onClick={startCamera} className="px-6 py-3 bg-blue-600 rounded-lg">Aktifkan Kamera</button>
            <button onClick={freezeFrame} className="px-6 py-3 bg-emerald-600 rounded-lg">Bekukan Frame</button>
          </>
        )}
        {frozen && (
          <button
            onClick={() => { setFrozen(false); setPoints([]); }}
            className="px-6 py-3 bg-slate-600 rounded-lg"
          >
            Ambil Ulang
          </button>
        )}
      </div>

      {frozen && points.length === 2 && (
        <div className="flex gap-3 items-end">
          <div>
            <label className="block text-sm mb-1" htmlFor="realCm">Panjang Asli (cm)</label>
            <input
              id="realCm"
              type="number"
              className="p-3 rounded bg-slate-700 text-lg w-40"
              value={realCm}
              onChange={(e) => setRealCm(e.target.value)}
            />
          </div>
          <button onClick={confirmCalibration} className="px-6 py-3 bg-blue-600 rounded-lg font-semibold">
            Konfirmasi Kalibrasi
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

- [ ] **Step 3: Verifikasi manual lewat browser**

Run: `npm run dev`, buka `/calibration`.
Expected:
- "Aktifkan Kamera" meminta izin, video tampil.
- "Bekukan Frame" membekukan gambar; video disembunyikan, canvas tampil.
- Dua klik pada canvas menggambar titik+garis; field cm muncul.
- "Konfirmasi Kalibrasi" dengan cm > 0 → redirect ke `/zones`.
- Buka DevTools > Application > IndexedDB > `ergonomi_assessment_db` > `workspaceConfig`: satu baris dengan `pxPerCm` masuk akal (bukan `NaN`/`Infinity`).

- [ ] **Step 4: Commit**

```bash
git add app/calibration/page.tsx
git commit -m "feat: halaman kalibrasi - klik dua titik + input panjang cm"
```

---

### Task 12: Halaman `/zones`

**Files:**
- Create: `app/zones/page.tsx`

**Interfaces:**
- Consumes: `Zone`, `ZoneKind`, `Rect` dari `@/lib/workspace/zones`; `saveWorkspaceConfig`, `getWorkspaceConfig` dari `@/lib/db/repository`.
- Produces: halaman React di rute `/zones`.

**Catatan verifikasi:** TIDAK di-TDD — diverifikasi manual (Step 3).

- [ ] **Step 1: Implementasi**

`app/zones/page.tsx`:
```tsx
'use client';

import { useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import type { Zone, ZoneKind, Rect } from '@/lib/workspace/zones';
import { saveWorkspaceConfig, getWorkspaceConfig } from '@/lib/db/repository';

const ZONE_LABELS: Record<ZoneKind, string> = {
  part_bin: 'Benda Kerja',
  assembly: 'Rakit',
  tool: 'Tool',
};

const ZONE_COLORS: Record<ZoneKind, string> = {
  part_bin: '#f59e0b',
  assembly: '#22d3ee',
  tool: '#a78bfa',
};

export default function ZonesPage() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [frozen, setFrozen] = useState(false);
  const [activeKind, setActiveKind] = useState<ZoneKind>('part_bin');
  const [zones, setZones] = useState<Zone[]>([]);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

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
    } catch {
      setError('Gagal mengakses kamera. Pastikan izin kamera aktif dan kamera terhubung.');
    }
  }, []);

  const freezeFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    setFrozen(true);
  }, []);

  const redraw = useCallback(
    (allZones: Zone[], liveRect?: { kind: ZoneKind; rect: Rect }) => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      for (const z of allZones) {
        ctx.strokeStyle = ZONE_COLORS[z.kind];
        ctx.lineWidth = 3;
        ctx.strokeRect(z.rect.x, z.rect.y, z.rect.w, z.rect.h);
        ctx.fillStyle = ZONE_COLORS[z.kind];
        ctx.font = '16px sans-serif';
        ctx.fillText(ZONE_LABELS[z.kind], z.rect.x + 4, z.rect.y + 18);
      }
      if (liveRect) {
        ctx.strokeStyle = ZONE_COLORS[liveRect.kind];
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(liveRect.rect.x, liveRect.rect.y, liveRect.rect.w, liveRect.rect.h);
        ctx.setLineDash([]);
      }
    },
    [],
  );

  function toCanvasPoint(e: React.MouseEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
  }

  function handleMouseDown(e: React.MouseEvent<HTMLCanvasElement>) {
    if (!frozen) return;
    setDragStart(toCanvasPoint(e));
  }

  function handleMouseMove(e: React.MouseEvent<HTMLCanvasElement>) {
    if (!dragStart) return;
    const current = toCanvasPoint(e);
    const rect: Rect = {
      x: Math.min(dragStart.x, current.x),
      y: Math.min(dragStart.y, current.y),
      w: Math.abs(current.x - dragStart.x),
      h: Math.abs(current.y - dragStart.y),
    };
    redraw(zones, { kind: activeKind, rect });
  }

  function handleMouseUp(e: React.MouseEvent<HTMLCanvasElement>) {
    if (!dragStart) return;
    const current = toCanvasPoint(e);
    const rect: Rect = {
      x: Math.min(dragStart.x, current.x),
      y: Math.min(dragStart.y, current.y),
      w: Math.abs(current.x - dragStart.x),
      h: Math.abs(current.y - dragStart.y),
    };
    setDragStart(null);
    if (rect.w < 10 || rect.h < 10) {
      redraw(zones);
      return;
    }
    const nextZones = [...zones.filter((z) => z.kind !== activeKind), { kind: activeKind, rect }];
    setZones(nextZones);
    redraw(nextZones);
  }

  async function confirmZones() {
    const required: ZoneKind[] = ['part_bin', 'assembly', 'tool'];
    const missing = required.filter((k) => !zones.some((z) => z.kind === k));
    if (missing.length > 0) {
      setError(`Gambar dulu zona: ${missing.map((k) => ZONE_LABELS[k]).join(', ')}.`);
      return;
    }
    const existing = await getWorkspaceConfig();
    if (!existing) {
      setError('Kalibrasi belum ada. Kembali ke halaman kalibrasi.');
      return;
    }
    await saveWorkspaceConfig(existing.calibration, zones);
    router.push('/assessment');
  }

  return (
    <main className="min-h-screen bg-slate-900 text-white p-6 flex flex-col items-center gap-4">
      <h1 className="text-2xl font-bold">Tandai Zona Kerja</h1>

      {error && (
        <div className="w-full max-w-2xl bg-red-900/50 border border-red-700 rounded-lg p-4">&#9888; {error}</div>
      )}

      <div className="relative">
        <video ref={videoRef} className={frozen ? 'hidden' : 'max-w-2xl rounded-lg'} autoPlay playsInline muted />
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          className={frozen ? 'max-w-2xl rounded-lg cursor-crosshair' : 'hidden'}
        />
      </div>

      {!frozen && (
        <div className="flex gap-3">
          <button onClick={startCamera} className="px-6 py-3 bg-blue-600 rounded-lg">Aktifkan Kamera</button>
          <button onClick={freezeFrame} className="px-6 py-3 bg-emerald-600 rounded-lg">Bekukan Frame</button>
        </div>
      )}

      {frozen && (
        <>
          <div className="flex gap-3">
            {(['part_bin', 'assembly', 'tool'] as ZoneKind[]).map((kind) => (
              <button
                key={kind}
                onClick={() => setActiveKind(kind)}
                className="px-4 py-2 rounded-lg font-semibold"
                style={{
                  backgroundColor: activeKind === kind ? ZONE_COLORS[kind] : '#334155',
                  color: activeKind === kind ? '#0f172a' : '#fff',
                }}
              >
                {ZONE_LABELS[kind]}
              </button>
            ))}
          </div>
          <button onClick={confirmZones} className="px-6 py-3 bg-blue-600 rounded-lg font-semibold">
            Konfirmasi Zona
          </button>
        </>
      )}
    </main>
  );
}
```

- [ ] **Step 2: Verifikasi type-check**

Run: `npx tsc --noEmit`
Expected: tidak ada error.

- [ ] **Step 3: Verifikasi manual lewat browser**

Run: `npm run dev`, buka `/zones` (setelah menyelesaikan `/calibration`).
Expected:
- Aktifkan kamera, bekukan frame.
- Pilih label "Benda Kerja", klik-tarik kotak → kotak oranye tergambar.
- Ulangi untuk "Rakit" (cyan) dan "Tool" (ungu).
- "Konfirmasi Zona" tanpa ketiga zona lengkap → pesan error menyebut zona yang hilang.
- Dengan ketiga zona lengkap → redirect ke `/assessment`.
- DevTools > IndexedDB > `workspaceConfig`: field `zones` berisi 3 entri dengan `kind` benar.

- [ ] **Step 4: Commit**

```bash
git add app/zones/page.tsx
git commit -m "feat: halaman zona - klik-tarik 3 kotak part_bin/assembly/tool"
```

---

### Task 13: Halaman `/assessment`

**Files:**
- Create: `app/assessment/page.tsx`

**Interfaces:**
- Consumes: `usePoseAssessment` dari `@/hooks/usePoseAssessment`; `useAssessmentStore` dari `@/store/assessment-store`; `getWorkspaceConfig` dari `@/lib/db/repository`; `PARAMETERS` dari `@/lib/ergonomics/parameters`; `ManualParamValues` dari `@/lib/ergonomics/finalize`; `WorkspaceConfig` dari `@/lib/db/workspace-schema`.
- Produces: halaman React di rute `/assessment` — capstone integrasi Rencana 2.

**Catatan verifikasi:** TIDAK di-TDD — diverifikasi manual (Step 3). Ini task yang membuktikan seluruh pipa (kamera → MoveNet → FrameComputer → agregasi → skor → Dexie) benar-benar bekerja ujung ke ujung.

- [ ] **Step 1: Implementasi**

`app/assessment/page.tsx`:
```tsx
'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { usePoseAssessment } from '@/hooks/usePoseAssessment';
import { useAssessmentStore } from '@/store/assessment-store';
import { getWorkspaceConfig } from '@/lib/db/repository';
import { PARAMETERS, type ParamCode } from '@/lib/ergonomics/parameters';
import type { WorkspaceConfig } from '@/lib/db/workspace-schema';
import type { ManualParamValues } from '@/lib/ergonomics/finalize';

export default function AssessmentPage() {
  const router = useRouter();
  const [workspace, setWorkspace] = useState<WorkspaceConfig | null>(null);
  const operator = useAssessmentStore((s) => s.operator);
  const status = useAssessmentStore((s) => s.status);
  const phase = useAssessmentStore((s) => s.phase);
  const liveScores = useAssessmentStore((s) => s.liveScores);
  const cameraError = useAssessmentStore((s) => s.cameraError);

  const [manual, setManual] = useState<ManualParamValues>({ H3: 0, H9: 0, E1: false, E2: 0 });
  const [savedId, setSavedId] = useState<number | null>(null);

  useEffect(() => {
    if (!operator) {
      router.push('/setup');
      return;
    }
    getWorkspaceConfig().then((config) => {
      if (!config) {
        router.push('/calibration');
        return;
      }
      setWorkspace(config);
    });
  }, [operator, router]);

  const fallbackWorkspace: WorkspaceConfig = { calibration: { pxPerCm: 1 }, zones: [], updatedAt: '' };
  const pose = usePoseAssessment(workspace ?? fallbackWorkspace);

  if (!workspace) {
    return <main className="min-h-screen bg-slate-900 text-white p-6">Memuat konfigurasi workspace...</main>;
  }

  async function handleStop() {
    const id = await pose.stop(manual);
    setSavedId(id);
  }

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

  return (
    <main className="min-h-screen bg-slate-900 text-white p-6 flex gap-6">
      <div className="flex-1">
        {cameraError && (
          <div className="bg-red-900/50 border border-red-700 rounded-lg p-4 mb-4 flex items-center justify-between">
            <span>&#9888; {cameraError}</span>
            <button onClick={() => pose.start()} className="px-4 py-2 bg-red-700 rounded">Coba Lagi</button>
          </div>
        )}
        <div className="relative">
          <video ref={pose.videoRef} className="w-full rounded-lg" autoPlay playsInline muted />
          <canvas ref={pose.canvasRef} className="absolute inset-0 w-full h-full" />
        </div>
        <div className="flex gap-3 mt-4">
          {status === 'idle' && (
            <button onClick={() => pose.start()} className="px-6 py-3 bg-emerald-600 rounded-lg font-semibold">
              Mulai
            </button>
          )}
          {status === 'running' && (
            <button onClick={() => pose.pause()} className="px-6 py-3 bg-amber-600 rounded-lg font-semibold">
              Jeda
            </button>
          )}
          {status === 'paused' && (
            <button onClick={() => pose.resume()} className="px-6 py-3 bg-emerald-600 rounded-lg font-semibold">
              Lanjut
            </button>
          )}
          {(status === 'running' || status === 'paused') && (
            <button onClick={handleStop} className="px-6 py-3 bg-red-600 rounded-lg font-semibold">
              Stop &amp; Simpan
            </button>
          )}
        </div>
        <p className="mt-2 text-slate-400">
          Fase saat ini: <span className="font-semibold text-white">{phase}</span>
        </p>
      </div>

      <div className="w-80 bg-slate-800 rounded-lg p-4 overflow-y-auto max-h-screen">
        <h2 className="font-bold mb-3">Parameter Otomatis</h2>
        <div className="space-y-2">
          {(Object.entries(liveScores) as [ParamCode, (typeof liveScores)[ParamCode]][]).map(
            ([code, score]) => (
              <div key={code} className="flex justify-between text-sm">
                <span>{code} — {PARAMETERS[code].name}</span>
                <span className="font-mono">{score!.value.toFixed(1)} ({score!.risk})</span>
              </div>
            ),
          )}
        </div>

        <h2 className="font-bold mt-6 mb-3">Input Manual</h2>
        <div className="space-y-3">
          <div>
            <label className="block text-xs mb-1" htmlFor="h3">H3 — Ketinggian Menarik/Mendorong (cm)</label>
            <input
              id="h3"
              type="number"
              className="w-full p-2 rounded bg-slate-700"
              value={manual.H3}
              onChange={(e) => setManual((m) => ({ ...m, H3: Number(e.target.value) }))}
            />
          </div>
          <div>
            <label className="block text-xs mb-1" htmlFor="h9">H9 — Pergantian Pegangan Tool (kali)</label>
            <input
              id="h9"
              type="number"
              className="w-full p-2 rounded bg-slate-700"
              value={manual.H9}
              onChange={(e) => setManual((m) => ({ ...m, H9: Number(e.target.value) }))}
            />
          </div>
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="e1"
              checked={manual.E1}
              onChange={(e) => setManual((m) => ({ ...m, E1: e.target.checked }))}
            />
            <label htmlFor="e1" className="text-xs">E1 — Ada Gerakan Mencari Benda</label>
          </div>
          <div>
            <label className="block text-xs mb-1" htmlFor="e2">E2 — Gerakan Mata Memastikan</label>
            <select
              id="e2"
              className="w-full p-2 rounded bg-slate-700"
              value={manual.E2}
              onChange={(e) => setManual((m) => ({ ...m, E2: Number(e.target.value) as 0 | 1 | 2 }))}
            >
              <option value={0}>Tidak Ada Gerakan</option>
              <option value={1}>Sekali</option>
              <option value={2}>Berulang</option>
            </select>
          </div>
        </div>
      </div>
    </main>
  );
}
```

- [ ] **Step 2: Verifikasi type-check**

Run: `npx tsc --noEmit`
Expected: tidak ada error.

- [ ] **Step 3: Verifikasi manual lewat browser — jalur lengkap ujung ke ujung**

Run: `npm run dev`, mulai dari `/setup` dengan `workspaceConfig` sudah ada (dari Task 11-12).
Expected:
- `/setup` → langsung ke `/assessment` (bukan `/calibration`).
- Klik "Mulai": video tampil, izin kamera diminta jika belum pernah.
- Setelah beberapa detik (model MoveNet dimuat pertama kali): overlay skeleton biru+titik hijau/merah tampil SEJAJAR TEPAT dengan tubuh di video (perbaikan temuan #7) — bukan bergeser.
- Berdiri di dalam salah satu zona (mis. dekat area yang ditandai "Benda Kerja" saat setup): panel "Parameter Otomatis" menampilkan nilai untuk H1/H2/F2 yang berubah mengikuti gerakan, label "Fase saat ini" berubah jadi `picking_part`.
- Pindah ke zona lain (mis. "Rakit"): fase berubah ke `assembling`, parameter yang tampil berganti ke B1/B2/H4/H5.
- Isi 4 field manual (H3, H9, E1, E2).
- Klik "Stop & Simpan": layar konfirmasi "Asesmen Tersimpan" muncul dengan ID.
- DevTools > IndexedDB > `assessments`: satu record baru dengan `params` berisi gabungan nilai computed + manual, `totalScore`/`maxScore` masuk akal (bukan 0 atau `NaN`).
- Uji error: cabut/matikan kamera lalu klik "Mulai" — pesan error spesifik tampil (bukan `alert()` browser), tombol "Coba Lagi" berfungsi setelah kamera dipasang kembali.

- [ ] **Step 4: Commit**

```bash
git add app/assessment/page.tsx
git commit -m "feat: halaman asesmen - kamera+overlay+parameter live+simpan"
```

---

## Self-Review

**Spec coverage** (dicek terhadap `docs/superpowers/specs/2026-07-18-rencana-2-kamera-pose-design.md`):
- Wrapper MoveNet via npm → Task 8 ✓
- `geometry.ts` murni → Task 2 ✓
- `compute.ts` (13 parameter computed, pemetaan zona persis tabel spec) → Task 4 ✓
- Tabel `workspaceConfig`, profil tunggal, terpisah dari snapshot per-asesmen → Task 6 ✓
- Hook `usePoseAssessment` membungkus kamera+loop+store → Task 9 ✓
- 4 halaman (`/setup`, `/calibration`, `/zones`, `/assessment`) → Task 10-13 ✓
- Alur "langsung ke asesmen jika workspaceConfig ada, else kalibrasi→zona" → Task 10 (redirect logic), diverifikasi manual di Task 13 Step 3 ✓
- Interaksi kalibrasi (klik 2 titik + input cm) → Task 11 ✓
- Interaksi zona (klik-tarik per label) → Task 12 ✓
- Penanganan error spesifik per kondisi (izin/perangkat/model) → Task 9 (`startCamera`), Task 11 (halaman kalibrasi punya salinan serupa) ✓
- Menekan Stop memanggil `saveAssessment()` sungguhan → Task 9 (`stop()`), diverifikasi Task 13 ✓
- Perbaikan #7 (overlay skeleton scaled+sejajar) → Task 9 (`drawOverlay`, komentar eksplisit) ✓
- Perbaikan #8 (titik tengah H1 dari lebar video, bukan hardcode 320) → Task 4 (`H1` dihitung dari jarak wrist-ke-zona, bukan konstanta) ✓
- Perbaikan #9 (setting resolusi/mirror benar-benar dipakai) → sebagian: resolusi dipakai (`getUserMedia` constraints di Task 9/11/12); mirror TIDAK diimplementasikan penuh di rencana ini karena UI togglenya ada di `/settings` (Rencana 3) — **dicatat sebagai gap yang disengaja**, bukan diam-diam dilewati.
- Guard `tsconfig.json` → Task 1 ✓
- Testing: murni diuji Vitest, kamera diverifikasi manual → seluruh task menyatakan eksplisit ✓

**Gap yang disengaja (bukan kelalaian):** dukungan mirror penuh (flag dikonsumsi oleh `drawOverlay`) ditunda ke saat halaman `/settings` dibangun di Rencana 3, karena tanpa UI untuk mengubahnya, menambahkan parameter `mirror` ke `usePoseAssessment` sekarang hanya berarti nilai konstan `false` yang tidak bisa diuji bedanya. Dicatat di sini secara eksplisit alih-alih disembunyikan.

**Placeholder scan:** tidak ada TBD/TODO; setiap step berisi kode lengkap atau instruksi verifikasi manual yang konkret (bukan "test secukupnya").

**Type consistency:** `Pose`/`Keypoint` (Task 2) dipakai identik oleh `compute.ts` (Task 4) dan `detector.ts` (Task 8); `ManualParamValues` (Task 5) dipakai identik oleh hook (Task 9) dan halaman asesmen (Task 13); `WorkspaceConfig` (Task 6) dipakai identik oleh hook dan ketiga halaman kamera; `FrameInput`/`ComputedFrame` (Task 4) hanya dikonsumsi hook, tidak bocor ke halaman.
