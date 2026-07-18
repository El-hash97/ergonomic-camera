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
