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
