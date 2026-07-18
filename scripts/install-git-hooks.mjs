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
