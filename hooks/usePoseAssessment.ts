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

/** Menggambar overlay skeleton, diskalakan ke resolusi video asli (bukan
 * ukuran CSS) — perbaikan temuan #7. Parameter `mirror` membalik gambar
 * secara horizontal agar overlay tetap sejajar dengan feed video yang
 * di-mirror (setting dari /settings, Rencana 3). */
function drawOverlay(canvas: HTMLCanvasElement, video: HTMLVideoElement, pose: Pose, mirror: boolean): void {
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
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
      ctx.beginPath();
      ctx.arc(kp.x, kp.y, 5, 0, 2 * Math.PI);
      ctx.fillStyle = kp.score > 0.5 ? '#10b981' : '#ef4444';
      ctx.fill();
    }
  }
  ctx.restore();
}

export function usePoseAssessment(workspace: WorkspaceConfig) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameComputerRef = useRef(new FrameComputer());
  const aggregatorsRef = useRef<Partial<Record<ParamCode, ValueAggregator>>>({});
  const rafRef = useRef<number | null>(null);
  const runningRef = useRef(false);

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
    try {
      const detector = await loadDetector();
      const pose = await detectPose(detector, videoRef.current);
      if (pose) {
        if (canvasRef.current) {
          drawOverlay(canvasRef.current, videoRef.current, pose, getSettings().mirror);
        }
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
