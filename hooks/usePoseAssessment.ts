'use client';

import { useCallback, useEffect, useRef } from 'react';
import { loadDetector, detectPose } from '../lib/pose/detector';
import type { Pose } from '../lib/pose/geometry';
import { FrameComputer } from '../lib/ergonomics/compute';
import { ValueAggregator } from '../lib/ergonomics/aggregate';
import { finalizeAssessment, type ManualParamValues } from '../lib/ergonomics/finalize';
import { PARAM_CODES, type ParamCode } from '../lib/ergonomics/parameters';
import { scoreParam } from '../lib/ergonomics/scoring';
import { generateRecommendations } from '../lib/ergonomics/recommendations';
import { saveAssessment } from '../lib/db/repository';
import type { WorkspaceConfig } from '../lib/db/workspace-schema';
import { useAssessmentStore } from '../store/assessment-store';
import { getSettings, resolutionDimensions } from '../lib/settings/settings-repo';

const SKELETON_CONNECTIONS: [string, string][] = [
  ['left_shoulder', 'right_shoulder'],
  ['left_shoulder', 'left_elbow'], ['left_elbow', 'left_wrist'],
  ['right_shoulder', 'right_elbow'], ['right_elbow', 'right_wrist'],
  ['left_shoulder', 'left_hip'], ['right_shoulder', 'right_hip'], ['left_hip', 'right_hip'],
  ['left_hip', 'left_knee'], ['left_knee', 'left_ankle'],
  ['right_hip', 'right_knee'], ['right_knee', 'right_ankle'],
];

/** Menggambar kotak status (kiri-atas, di luar transform mirror supaya teks
 * tidak terbalik) + pesan besar di tengah kalau tidak ada pose terdeteksi
 * sama sekali. Ini alat diagnosa sekaligus data real-time yang diminta. */
function drawStatusOverlay(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  pose: Pose | null,
  validKeypoints: number,
  avgConfidence: number,
  fps: number,
): void {
  const lines: { text: string; color: string }[] = pose
    ? [
        { text: 'Pose: Terdeteksi', color: '#10b981' },
        { text: `Keypoint valid: ${validKeypoints}/17`, color: '#e2e8f0' },
        { text: `Confidence rata-rata: ${(avgConfidence * 100).toFixed(0)}%`, color: '#e2e8f0' },
        { text: `FPS: ${fps.toFixed(0)}`, color: '#e2e8f0' },
      ]
    : [
        { text: 'Pose: Tidak Terdeteksi', color: '#ef4444' },
        { text: `FPS: ${fps.toFixed(0)}`, color: '#e2e8f0' },
      ];

  const padding = 10;
  const lineHeight = 20;
  const boxWidth = 240;
  const boxHeight = lines.length * lineHeight + padding * 2;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
  ctx.fillRect(padding, padding, boxWidth, boxHeight);
  ctx.font = '14px monospace';
  lines.forEach((line, i) => {
    ctx.fillStyle = line.color;
    ctx.fillText(line.text, padding * 2, padding + i * lineHeight + 3);
  });

  if (!pose) {
    const msg = 'Tidak ada pose terdeteksi — pastikan tubuh terlihat jelas & pencahayaan cukup';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const msgWidth = ctx.measureText(msg).width;
    const boxPad = 12;
    const midY = canvas.height / 2;
    ctx.fillStyle = 'rgba(127, 29, 29, 0.85)';
    ctx.fillRect(canvas.width / 2 - msgWidth / 2 - boxPad, midY - 14 - boxPad, msgWidth + boxPad * 2, 28 + boxPad * 2);
    ctx.fillStyle = '#fecaca';
    ctx.fillText(msg, canvas.width / 2, midY);
  }
}

/** Menggambar overlay skeleton, diskalakan ke resolusi video asli (bukan
 * ukuran CSS) — perbaikan temuan #7. Parameter `mirror` membalik gambar
 * secara horizontal agar overlay tetap sejajar dengan feed video yang
 * di-mirror (setting dari /settings, Rencana 3). `pose` boleh null (tidak
 * ada tubuh terdeteksi) — kotak status & pesan tetap digambar supaya
 * operator tahu alasannya, bukan diam tanpa umpan balik. Kotak status
 * digambar SETELAH ctx.restore() supaya tidak ikut terbalik saat mirror
 * aktif. */
function drawOverlay(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  pose: Pose | null,
  mirror: boolean,
  fps: number,
): void {
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  let validKeypoints = 0;
  let avgConfidence = 0;

  if (pose) {
    ctx.save();
    if (mirror) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }

    const byName = new Map(pose.keypoints.map((kp) => [kp.name, kp]));
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2;
    for (const [a, b] of SKELETON_CONNECTIONS) {
      const kpA = byName.get(a);
      const kpB = byName.get(b);
      if (kpA && kpB && kpA.score > 0.3 && kpB.score > 0.3) {
        ctx.beginPath();
        ctx.moveTo(kpA.x, kpA.y);
        ctx.lineTo(kpB.x, kpB.y);
        ctx.stroke();
      }
    }
    for (const kp of pose.keypoints) {
      if (kp.score > 0.3) {
        validKeypoints++;
        ctx.beginPath();
        ctx.arc(kp.x, kp.y, 5, 0, 2 * Math.PI);
        ctx.fillStyle = kp.score > 0.5 ? '#10b981' : '#ef4444';
        ctx.fill();
      }
    }
    avgConfidence = pose.keypoints.reduce((sum, kp) => sum + kp.score, 0) / pose.keypoints.length;
    ctx.restore();
  }

  drawStatusOverlay(ctx, canvas, pose, validKeypoints, avgConfidence, fps);
}

export function usePoseAssessment(workspace: WorkspaceConfig) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameComputerRef = useRef(new FrameComputer());
  const aggregatorsRef = useRef<Partial<Record<ParamCode, ValueAggregator>>>({});
  const rafRef = useRef<number | null>(null);
  const runningRef = useRef(false);
  const lastFrameTimeRef = useRef<number>(0);
  const fpsRef = useRef<number>(0);

  const store = useAssessmentStore();

  const getAggregator = useCallback((code: ParamCode) => {
    if (!aggregatorsRef.current[code]) {
      aggregatorsRef.current[code] = new ValueAggregator();
    }
    return aggregatorsRef.current[code]!;
  }, []);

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
      store.setCameraError(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        store.setCameraError('Akses kamera ditolak. Aktifkan izin kamera di pengaturan browser.');
      } else if (err instanceof DOMException && err.name === 'NotFoundError') {
        store.setCameraError('Kamera tidak ditemukan. Pastikan kamera terhubung.');
      } else {
        store.setCameraError('Gagal mengakses kamera. Coba lagi.');
      }
      throw err;
    }
  }, [store]);

  const loop = useCallback(async () => {
    if (!runningRef.current || !videoRef.current) return;

    const now = performance.now();
    const delta = now - lastFrameTimeRef.current;
    lastFrameTimeRef.current = now;
    if (delta > 0 && delta < 1000) {
      const instantFps = 1000 / delta;
      fpsRef.current = fpsRef.current === 0 ? instantFps : fpsRef.current * 0.9 + instantFps * 0.1;
    }

    try {
      const detector = await loadDetector();
      const pose = await detectPose(detector, videoRef.current);
      if (canvasRef.current) {
        drawOverlay(canvasRef.current, videoRef.current, pose, getSettings().mirror, fpsRef.current);
      }
      if (pose) {
        const { phase, values } = frameComputerRef.current.processFrame({
          pose,
          zones: workspace.zones,
          calibration: workspace.calibration,
        });
        store.setPhase(phase);
        for (const code of Object.keys(values) as ParamCode[]) {
          const value = values[code]!;
          getAggregator(code).push(value);
          store.updateLiveScore(code, scoreParam(code, value));
        }
      }
      store.setCameraError(null);
    } catch {
      store.setCameraError(
        'Gagal memuat model deteksi. Periksa koneksi internet (hanya diperlukan saat pertama kali).',
      );
    }
    if (runningRef.current) {
      rafRef.current = requestAnimationFrame(() => { void loop(); });
    }
  }, [workspace, store, getAggregator]);

  const start = useCallback(async () => {
    await startCamera();
    runningRef.current = true;
    store.setStatus('running');
    void loop();
  }, [startCamera, loop, store]);

  const pause = useCallback(() => {
    runningRef.current = false;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    store.setStatus('paused');
  }, [store]);

  const resume = useCallback(() => {
    runningRef.current = true;
    store.setStatus('running');
    void loop();
  }, [loop, store]);

  const stop = useCallback(
    async (manual: ManualParamValues): Promise<number> => {
      runningRef.current = false;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (videoRef.current?.srcObject) {
        (videoRef.current.srcObject as MediaStream).getTracks().forEach((t) => t.stop());
      }

      const computedStats: Parameters<typeof finalizeAssessment>[0] = {};
      for (const code of PARAM_CODES) {
        const agg = aggregatorsRef.current[code];
        if (agg) computedStats[code] = agg.stats();
      }

      const { params, totalScore, maxScore, riskLevel } = finalizeAssessment(computedStats, manual);
      const durationSeconds = store.startedAt ? Math.round((Date.now() - store.startedAt) / 1000) : 0;

      const id = await saveAssessment({
        operatorId: store.operator?.operatorId ?? '',
        operatorName: store.operator?.operatorName ?? '',
        department: store.operator?.department ?? '',
        taskDesc: store.operator?.taskDesc ?? '',
        timestamp: new Date().toISOString(),
        durationSeconds,
        totalScore,
        maxScore,
        riskLevel,
        unverified: true,
        calibration: workspace.calibration,
        zones: workspace.zones,
        params,
        recommendations: generateRecommendations(params),
      });

      store.setStatus('stopped');
      return id;
    },
    [store, workspace],
  );

  useEffect(
    () => () => {
      runningRef.current = false;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (videoRef.current?.srcObject) {
        (videoRef.current.srcObject as MediaStream).getTracks().forEach((t) => t.stop());
      }
    },
    [],
  );

  return { videoRef, canvasRef, start, pause, resume, stop };
}
