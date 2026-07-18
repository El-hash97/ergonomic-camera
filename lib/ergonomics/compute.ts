import type { ParamCode } from './parameters';
import type { Pose } from '../pose/geometry';
import {
  getKeypoint, isConfident, betterOf, angleOfLine, rotationBetween, bendAngle,
} from '../pose/geometry';
import { StepCounter } from '../pose/step-counter';
import type { Calibration } from '../workspace/calibration';
import { pixelDistance, pxToCm } from '../workspace/calibration';
import type { Zone } from '../workspace/zones';
import { zoneAt, centerOf } from '../workspace/zones';
import { PhaseTracker, type Phase } from '../workspace/phase';

export interface FrameInput {
  pose: Pose;
  zones: Zone[];
  calibration: Calibration;
}

export interface ComputedFrame {
  phase: Phase;
  values: Partial<Record<ParamCode, number>>;
}

const MIN_SCORE = 0.5;
const ZONE_MARGIN = 20;

/**
 * Menghubungkan satu frame pose + zona + kalibrasi menjadi nilai parameter
 * ergonomi. Stateful (melacak fase & langkah antar-frame) tapi murni: tidak
 * menyentuh DOM/kamera — pola yang sama seperti PhaseTracker Rencana 1.
 *
 * Formula tiap parameter UNVERIFIED (lihat spec desain, bagian "Formula
 * juga belum tervalidasi") — asumsi masuk akal, bukan kebenaran tervalidasi.
 *
 * Pemetaan zona -> parameter mengikuti tabel zona kerja Rencana 1:
 * part_bin -> H1,H2,F1,F2 · assembly -> H4,H5,B1,B2 · tool -> H6,H7,H8,F3,F4.
 */
export class FrameComputer {
  private phaseTracker = new PhaseTracker();
  private partSteps = new StepCounter();
  private toolSteps = new StepCounter();
  private currentPhase: Phase = 'idle';

  processFrame(input: FrameInput): ComputedFrame {
    const { pose, zones, calibration } = input;

    const leftWrist = getKeypoint(pose, 'left_wrist');
    const rightWrist = getKeypoint(pose, 'right_wrist');
    const wrist = betterOf(leftWrist, rightWrist);

    const leftAnkle = getKeypoint(pose, 'left_ankle');
    const rightAnkle = getKeypoint(pose, 'right_ankle');
    const ankle = betterOf(leftAnkle, rightAnkle);

    const leftShoulder = getKeypoint(pose, 'left_shoulder');
    const rightShoulder = getKeypoint(pose, 'right_shoulder');
    const leftHip = getKeypoint(pose, 'left_hip');
    const rightHip = getKeypoint(pose, 'right_hip');

    const zoneKind = isConfident(wrist, MIN_SCORE) ? zoneAt(wrist, zones, ZONE_MARGIN) : null;
    const phase = this.phaseTracker.update(zoneKind);

    if (phase !== this.currentPhase) {
      if (phase === 'picking_part') this.partSteps.reset();
      if (phase === 'picking_tool') this.toolSteps.reset();
      this.currentPhase = phase;
    }

    const values: Partial<Record<ParamCode, number>> = {};

    if (phase === 'picking_part') {
      const partBin = zones.find((z) => z.kind === 'part_bin');
      if (partBin && isConfident(wrist, MIN_SCORE)) {
        values.H1 = pxToCm(pixelDistance(wrist, centerOf(partBin.rect)), calibration);
      }
      if (isConfident(wrist, MIN_SCORE) && isConfident(ankle, MIN_SCORE)) {
        values.H2 = pxToCm(Math.abs(ankle.y - wrist.y), calibration);
      }
      if (isConfident(leftAnkle, MIN_SCORE) && isConfident(rightAnkle, MIN_SCORE)) {
        const sepCm = pxToCm(pixelDistance(leftAnkle, rightAnkle), calibration);
        values.F1 = this.partSteps.update(sepCm);
      }
      if (isConfident(leftShoulder, MIN_SCORE) && isConfident(rightShoulder, MIN_SCORE)) {
        values.F2 = angleOfLine(leftShoulder, rightShoulder);
      }
    }

    if (phase === 'assembling') {
      const assembly = zones.find((z) => z.kind === 'assembly');
      if (assembly && isConfident(ankle, MIN_SCORE)) {
        values.H4 = pxToCm(pixelDistance(ankle, centerOf(assembly.rect)), calibration);
      }
      if (isConfident(wrist, MIN_SCORE) && isConfident(ankle, MIN_SCORE)) {
        values.H5 = pxToCm(Math.abs(ankle.y - wrist.y), calibration);
      }
      if (
        isConfident(leftShoulder, MIN_SCORE) && isConfident(rightShoulder, MIN_SCORE) &&
        isConfident(leftHip, MIN_SCORE) && isConfident(rightHip, MIN_SCORE)
      ) {
        const shoulderAngle = angleOfLine(leftShoulder, rightShoulder);
        const hipAngle = angleOfLine(leftHip, rightHip);
        values.B1 = rotationBetween(shoulderAngle, hipAngle);
      }
      if (isConfident(leftShoulder, MIN_SCORE) && isConfident(leftHip, MIN_SCORE)) {
        values.B2 = bendAngle(leftShoulder, leftHip);
      }
    }

    if (phase === 'picking_tool') {
      const tool = zones.find((z) => z.kind === 'tool');
      const assembly = zones.find((z) => z.kind === 'assembly');
      if (tool && isConfident(wrist, MIN_SCORE)) {
        values.H6 = pxToCm(pixelDistance(wrist, centerOf(tool.rect)), calibration);
      }
      if (isConfident(wrist, MIN_SCORE) && isConfident(ankle, MIN_SCORE)) {
        values.H7 = pxToCm(Math.abs(ankle.y - wrist.y), calibration);
      }
      if (tool && assembly) {
        values.H8 = pxToCm(pixelDistance(centerOf(tool.rect), centerOf(assembly.rect)), calibration);
      }
      if (isConfident(leftAnkle, MIN_SCORE) && isConfident(rightAnkle, MIN_SCORE)) {
        const sepCm = pxToCm(pixelDistance(leftAnkle, rightAnkle), calibration);
        values.F3 = this.toolSteps.update(sepCm);
      }
      if (isConfident(leftShoulder, MIN_SCORE) && isConfident(rightShoulder, MIN_SCORE)) {
        values.F4 = angleOfLine(leftShoulder, rightShoulder);
      }
    }

    return { phase, values };
  }
}
