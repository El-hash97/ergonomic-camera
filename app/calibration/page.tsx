'use client';

import { useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { calibrate, type Point } from '@/lib/workspace/calibration';
import { saveWorkspaceConfig, getWorkspaceConfig } from '@/lib/db/repository';
import { getSettings, resolutionDimensions } from '@/lib/settings/settings-repo';

export default function CalibrationPage() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [frozen, setFrozen] = useState(false);
  const [points, setPoints] = useState<Point[]>([]);
  const [realCm, setRealCm] = useState('');
  const [error, setError] = useState<string | null>(null);

  const startCamera = useCallback(async () => {
    try {
      const { width, height } = resolutionDimensions(getSettings().resolution);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: width }, height: { ideal: height } },
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setError(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        setError('Akses kamera ditolak. Aktifkan izin kamera di pengaturan browser.');
      } else if (err instanceof DOMException && err.name === 'NotFoundError') {
        setError('Kamera tidak ditemukan. Pastikan kamera terhubung.');
      } else {
        setError('Gagal mengakses kamera. Coba lagi.');
      }
    }
  }, []);

  const freezeFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    setFrozen(true);
    setPoints([]);
  }, []);

  const handleCanvasClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!frozen || points.length >= 2) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const x = (e.clientX - rect.left) * scaleX;
      const y = (e.clientY - rect.top) * scaleY;
      const next = [...points, { x, y }];
      setPoints(next);

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, 2 * Math.PI);
      ctx.fill();
      if (next.length === 2) {
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(next[0].x, next[0].y);
        ctx.lineTo(next[1].x, next[1].y);
        ctx.stroke();
      }
    },
    [frozen, points],
  );

  async function confirmCalibration() {
    const cm = parseFloat(realCm);
    if (points.length !== 2 || !cm || cm <= 0) {
      setError('Klik dua titik dan isi panjang asli (cm) lebih dari nol.');
      return;
    }
    try {
      const calibration = calibrate(points[0], points[1], cm);
      const existing = await getWorkspaceConfig();
      await saveWorkspaceConfig(calibration, existing?.zones ?? []);
      router.push('/zones');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kalibrasi gagal.');
    }
  }

  return (
    <main className="min-h-screen bg-slate-900 text-white p-6 flex flex-col items-center gap-4">
      <h1 className="text-2xl font-bold">Kalibrasi Kamera</h1>
      <p className="text-slate-300 max-w-lg text-center">
        Tunjukkan benda berukuran pasti (mis. penggaris) ke kamera, bekukan frame,
        lalu klik dua titik di ujung-ujung benda tersebut.
      </p>

      {error && (
        <div className="w-full max-w-2xl bg-red-900/50 border border-red-700 rounded-lg p-4 flex items-center justify-between">
          <span>&#9888; {error}</span>
          <button onClick={startCamera} className="px-4 py-2 bg-red-700 rounded">Coba Lagi</button>
        </div>
      )}

      <div className="relative">
        <video ref={videoRef} className={frozen ? 'hidden' : 'max-w-2xl rounded-lg'} autoPlay playsInline muted />
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          className={frozen ? 'max-w-2xl rounded-lg cursor-crosshair' : 'hidden'}
        />
      </div>

      <div className="flex gap-3">
        {!frozen && (
          <>
            <button onClick={startCamera} className="px-6 py-3 bg-blue-600 rounded-lg">Aktifkan Kamera</button>
            <button onClick={freezeFrame} className="px-6 py-3 bg-emerald-600 rounded-lg">Bekukan Frame</button>
          </>
        )}
        {frozen && (
          <button
            onClick={() => { setFrozen(false); setPoints([]); }}
            className="px-6 py-3 bg-slate-600 rounded-lg"
          >
            Ambil Ulang
          </button>
        )}
      </div>

      {frozen && points.length === 2 && (
        <div className="flex gap-3 items-end">
          <div>
            <label className="block text-sm mb-1" htmlFor="realCm">Panjang Asli (cm)</label>
            <input
              id="realCm"
              type="number"
              className="p-3 rounded bg-slate-700 text-lg w-40"
              value={realCm}
              onChange={(e) => setRealCm(e.target.value)}
            />
          </div>
          <button onClick={confirmCalibration} className="px-6 py-3 bg-blue-600 rounded-lg font-semibold">
            Konfirmasi Kalibrasi
          </button>
        </div>
      )}
    </main>
  );
}
