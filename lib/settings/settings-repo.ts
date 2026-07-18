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
