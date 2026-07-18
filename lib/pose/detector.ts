'use client';

import * as poseDetection from '@tensorflow-models/pose-detection';
import '@tensorflow/tfjs-backend-webgl';
import type { Pose } from './geometry';

let detectorPromise: Promise<poseDetection.PoseDetector> | null = null;

/**
 * Memuat model MoveNet SinglePose Lightning (npm, bukan CDN — lihat spec
 * induk soal alasan npm dipilih). Hasilnya di-cache; kegagalan memuat
 * membersihkan cache supaya percobaan berikutnya bisa retry, bukan
 * mengembalikan promise yang sudah gagal selamanya.
 */
export function loadDetector(): Promise<poseDetection.PoseDetector> {
  if (!detectorPromise) {
    detectorPromise = poseDetection
      .createDetector(poseDetection.SupportedModels.MoveNet, {
        modelType: poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING,
      })
      .catch((err) => {
        detectorPromise = null;
        throw err;
      });
  }
  return detectorPromise;
}

export async function detectPose(
  detector: poseDetection.PoseDetector,
  video: HTMLVideoElement,
): Promise<Pose | null> {
  const poses = await detector.estimatePoses(video);
  if (poses.length === 0) return null;
  const [pose] = poses;
  return {
    score: pose.score ?? 0,
    keypoints: pose.keypoints.map((kp) => ({
      name: kp.name ?? '',
      x: kp.x,
      y: kp.y,
      score: kp.score ?? 0,
    })),
  };
}
