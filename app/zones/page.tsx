'use client';

import { useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import type { Zone, ZoneKind, Rect } from '@/lib/workspace/zones';
import { saveWorkspaceConfig, getWorkspaceConfig } from '@/lib/db/repository';
import { getSettings, resolutionDimensions } from '@/lib/settings/settings-repo';

const ZONE_LABELS: Record<ZoneKind, string> = {
  part_bin: 'Benda Kerja',
  assembly: 'Rakit',
  tool: 'Tool',
};

const ZONE_COLORS: Record<ZoneKind, string> = {
  part_bin: '#f59e0b',
  assembly: '#22d3ee',
  tool: '#a78bfa',
};

export default function ZonesPage() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [frozen, setFrozen] = useState(false);
  const [activeKind, setActiveKind] = useState<ZoneKind>('part_bin');
  const [zones, setZones] = useState<Zone[]>([]);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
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
    } catch {
      setError('Gagal mengakses kamera. Pastikan izin kamera aktif dan kamera terhubung.');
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
  }, []);

  const redraw = useCallback(
    (allZones: Zone[], liveRect?: { kind: ZoneKind; rect: Rect }) => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      for (const z of allZones) {
        ctx.strokeStyle = ZONE_COLORS[z.kind];
        ctx.lineWidth = 3;
        ctx.strokeRect(z.rect.x, z.rect.y, z.rect.w, z.rect.h);
        ctx.fillStyle = ZONE_COLORS[z.kind];
        ctx.font = '16px sans-serif';
        ctx.fillText(ZONE_LABELS[z.kind], z.rect.x + 4, z.rect.y + 18);
      }
      if (liveRect) {
        ctx.strokeStyle = ZONE_COLORS[liveRect.kind];
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(liveRect.rect.x, liveRect.rect.y, liveRect.rect.w, liveRect.rect.h);
        ctx.setLineDash([]);
      }
    },
    [],
  );

  function toCanvasPoint(e: React.MouseEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
  }

  function handleMouseDown(e: React.MouseEvent<HTMLCanvasElement>) {
    if (!frozen) return;
    setDragStart(toCanvasPoint(e));
  }

  function handleMouseMove(e: React.MouseEvent<HTMLCanvasElement>) {
    if (!dragStart) return;
    const current = toCanvasPoint(e);
    const rect: Rect = {
      x: Math.min(dragStart.x, current.x),
      y: Math.min(dragStart.y, current.y),
      w: Math.abs(current.x - dragStart.x),
      h: Math.abs(current.y - dragStart.y),
    };
    redraw(zones, { kind: activeKind, rect });
  }

  function handleMouseUp(e: React.MouseEvent<HTMLCanvasElement>) {
    if (!dragStart) return;
    const current = toCanvasPoint(e);
    const rect: Rect = {
      x: Math.min(dragStart.x, current.x),
      y: Math.min(dragStart.y, current.y),
      w: Math.abs(current.x - dragStart.x),
      h: Math.abs(current.y - dragStart.y),
    };
    setDragStart(null);
    if (rect.w < 10 || rect.h < 10) {
      redraw(zones);
      return;
    }
    const nextZones = [...zones.filter((z) => z.kind !== activeKind), { kind: activeKind, rect }];
    setZones(nextZones);
    redraw(nextZones);
  }

  async function confirmZones() {
    const required: ZoneKind[] = ['part_bin', 'assembly', 'tool'];
    const missing = required.filter((k) => !zones.some((z) => z.kind === k));
    if (missing.length > 0) {
      setError(`Gambar dulu zona: ${missing.map((k) => ZONE_LABELS[k]).join(', ')}.`);
      return;
    }
    const existing = await getWorkspaceConfig();
    if (!existing) {
      setError('Kalibrasi belum ada. Kembali ke halaman kalibrasi.');
      return;
    }
    await saveWorkspaceConfig(existing.calibration, zones);
    router.push('/assessment');
  }

  return (
    <main className="min-h-screen bg-slate-900 text-white p-6 flex flex-col items-center gap-4">
      <h1 className="text-2xl font-bold">Tandai Zona Kerja</h1>

      {error && (
        <div className="w-full max-w-2xl bg-red-900/50 border border-red-700 rounded-lg p-4">&#9888; {error}</div>
      )}

      <div className="relative">
        <video ref={videoRef} className={frozen ? 'hidden' : 'max-w-2xl rounded-lg'} autoPlay playsInline muted />
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          className={frozen ? 'max-w-2xl rounded-lg cursor-crosshair' : 'hidden'}
        />
      </div>

      {!frozen && (
        <div className="flex gap-3">
          <button onClick={startCamera} className="px-6 py-3 bg-blue-600 rounded-lg">Aktifkan Kamera</button>
          <button onClick={freezeFrame} className="px-6 py-3 bg-emerald-600 rounded-lg">Bekukan Frame</button>
        </div>
      )}

      {frozen && (
        <>
          <div className="flex gap-3">
            {(['part_bin', 'assembly', 'tool'] as ZoneKind[]).map((kind) => (
              <button
                key={kind}
                onClick={() => setActiveKind(kind)}
                className="px-4 py-2 rounded-lg font-semibold"
                style={{
                  backgroundColor: activeKind === kind ? ZONE_COLORS[kind] : '#334155',
                  color: activeKind === kind ? '#0f172a' : '#fff',
                }}
              >
                {ZONE_LABELS[kind]}
              </button>
            ))}
          </div>
          <button onClick={confirmZones} className="px-6 py-3 bg-blue-600 rounded-lg font-semibold">
            Konfirmasi Zona
          </button>
        </>
      )}
    </main>
  );
}
