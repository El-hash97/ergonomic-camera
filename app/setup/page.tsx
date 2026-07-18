'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAssessmentStore } from '@/store/assessment-store';
import { getWorkspaceConfig } from '@/lib/db/repository';

export default function SetupPage() {
  const router = useRouter();
  const setOperator = useAssessmentStore((s) => s.setOperator);
  const reset = useAssessmentStore((s) => s.reset);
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
    reset();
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
