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

const include = config.include ?? [];
if (include.includes('.next/dev/types/**/*.ts')) {
  console.error(
    '\n✖ tsconfig.json\'s "include" array contains ".next/dev/types/**/*.ts",\n' +
      '  a stray entry `next dev` adds automatically. This is the same class of\n' +
      '  auto-rewrite bug as the "jsx" check above, just a different symptom.\n\n' +
      '  Perbaikan: git checkout -- tsconfig.json   (jika perubahan belum di-commit)\n' +
      '             atau hapus baris itu secara manual lalu commit.\n',
  );
  process.exit(1);
}

console.log('✓ tsconfig.json OK (jsx: preserve)');
