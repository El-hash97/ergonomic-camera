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
