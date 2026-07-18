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
