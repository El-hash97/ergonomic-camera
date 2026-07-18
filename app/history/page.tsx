'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getAllAssessments } from '@/lib/db/repository';
import type { StoredAssessment } from '@/lib/db/schema';
import type { RiskLevel } from '@/lib/ergonomics/scoring';

const RISK_LEVELS: RiskLevel[] = ['Optimal', 'Light Risk', 'Medium Risk', 'High Risk', 'Critical'];

export default function HistoryPage() {
  const [assessments, setAssessments] = useState<StoredAssessment[]>([]);
  const [operatorFilter, setOperatorFilter] = useState('');
  const [riskFilter, setRiskFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useEffect(() => {
    getAllAssessments().then(setAssessments);
  }, []);

  const departments = Array.from(new Set(assessments.map((a) => a.department))).filter(Boolean);

  const filtered = assessments.filter((a) => {
    if (operatorFilter) {
      const q = operatorFilter.toLowerCase();
      if (!a.operatorId.toLowerCase().includes(q) && !a.operatorName.toLowerCase().includes(q)) return false;
    }
    if (riskFilter && a.riskLevel !== riskFilter) return false;
    if (departmentFilter && a.department !== departmentFilter) return false;
    if (dateFrom && a.timestamp < dateFrom) return false;
    if (dateTo && a.timestamp > `${dateTo}T23:59:59.999Z`) return false;
    return true;
  });

  return (
    <main className="min-h-screen bg-slate-900 text-white p-6 max-w-5xl mx-auto">
      <h1 className="text-2xl font-bold mb-4">Riwayat Asesmen</h1>

      <div className="flex flex-wrap gap-3 mb-4 bg-slate-800 p-4 rounded-lg">
        <input
          type="text"
          placeholder="Cari ID/Nama Operator"
          className="p-2 rounded bg-slate-700 text-sm"
          value={operatorFilter}
          onChange={(e) => setOperatorFilter(e.target.value)}
        />
        <select
          className="p-2 rounded bg-slate-700 text-sm"
          value={riskFilter}
          onChange={(e) => setRiskFilter(e.target.value)}
        >
          <option value="">Semua Risiko</option>
          {RISK_LEVELS.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        <select
          className="p-2 rounded bg-slate-700 text-sm"
          value={departmentFilter}
          onChange={(e) => setDepartmentFilter(e.target.value)}
        >
          <option value="">Semua Departemen</option>
          {departments.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <input
          type="date"
          className="p-2 rounded bg-slate-700 text-sm"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
        />
        <input
          type="date"
          className="p-2 rounded bg-slate-700 text-sm"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
        />
      </div>

      <div className="bg-slate-800 rounded-lg overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-slate-400 border-b border-slate-700">
              <th className="p-3">Tanggal</th><th className="p-3">Operator</th><th className="p-3">Departemen</th>
              <th className="p-3">Skor</th><th className="p-3">Risiko</th><th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr><td colSpan={6} className="p-6 text-center text-slate-500">Tidak ada asesmen yang cocok.</td></tr>
            )}
            {filtered.map((a) => (
              <tr key={a.id} className="border-b border-slate-700/50">
                <td className="p-3">{new Date(a.timestamp).toLocaleDateString('id-ID')}</td>
                <td className="p-3">{a.operatorName} ({a.operatorId})</td>
                <td className="p-3">{a.department}</td>
                <td className="p-3">{a.totalScore}/{a.maxScore}</td>
                <td className="p-3">{a.riskLevel}</td>
                <td className="p-3">
                  <Link href={`/results?id=${a.id}`} className="text-blue-400 hover:underline">Lihat</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
