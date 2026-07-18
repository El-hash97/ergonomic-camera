'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { getAssessment } from '@/lib/db/repository';
import type { StoredAssessment } from '@/lib/db/schema';
import { PARAMETERS } from '@/lib/ergonomics/parameters';
import { isUnverified } from '@/lib/ergonomics/thresholds';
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
  Critical: { color: '#991b1b', icon: '☠' },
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
    getAssessment(Number(id))
      .then((a) => setAssessment(a ?? null))
      .catch(() => setAssessment(null));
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
  const verifiedCount = assessment.params.filter((p) => !isUnverified(p.code)).length;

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

      <p className="text-sm text-slate-400 mb-6">
        {verifiedCount} dari {assessment.params.length} parameter tervalidasi terhadap standar MME
        (lihat <code className="text-slate-300">docs/reference/mme-ergonomic-standard.xls</code>).
      </p>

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
                  <td className="p-2 font-mono">
                    {p.code}
                    {isUnverified(p.code) && (
                      <span title="Belum tervalidasi terhadap standar MME" className="text-amber-500 ml-1">⚠</span>
                    )}
                  </td>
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
