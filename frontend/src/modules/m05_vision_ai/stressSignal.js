/**
 * M05 — Vision AI: ML Kit face presence & head-angle attention signal
 *
 * Converts on-device face detection output (VisionCamera + ML Kit Face Detection)
 * into a geometric 0–1 attention score without storing frames or guessing emotion weights (BR-25).
 *
 * Signals extracted per frame (strictly minimal):
 *   - facePresent  (is a face detected in the front camera?)
 *   - headAngle    (max of |yawAngle|, |pitchAngle|, |rollAngle| in degrees)
 *   - lookingAway  (true when face is missing or headAngle > ATTENTION.MAX_HEAD_ANGLE_DEG)
 *   - attention    (0–1; 1 = looking straight at screen, 0 = face missing or turned >= 35 deg)
 *
 * Sampling rate: 4 fps (DEFAULT_SAMPLE_INTERVAL_MS = 250 ms, within 2–5 fps target).
 */

import { ATTENTION } from '../../utils/constants';

export const DEFAULT_SAMPLE_INTERVAL_MS = ATTENTION.SAMPLE_INTERVAL_MS; // 250 ms = 4 fps

// Head angle (degrees) up to which attention stays 1.0, and where it reaches 0.0.
const FULL_ATTENTION_DEG = 10;
const ZERO_ATTENTION_DEG = 35;

const clamp01 = (n) => Math.max(0, Math.min(1, Number(n) || 0));
const round2 = (n) => Math.round(clamp01(n) * 100) / 100;

function readAngle(face, primary, fallback) {
  const raw = face?.[primary] ?? face?.[fallback] ?? 0;
  return Math.abs(Number(raw) || 0);
}

/**
 * Compute attention and orientation from ML Kit face presence + head angles.
 * Missing face gives attention = 0 and NEVER marks high stress (prevents false breaks).
 *
 * @param {object|null} face
 * @returns {{ attention: number, facePresent: boolean, lookingAway: boolean, headAngle: number|null, stress: number, frustration: number, boredom: number, confidence: number }}
 */
export function computeAttentionFromFace(face) {
  if (!face || face.facePresent === false) {
    return {
      attention: 0,
      facePresent: false,
      lookingAway: true,
      headAngle: null,
      stress: 0,
      frustration: 0,
      boredom: 0,
      confidence: 0,
    };
  }

  const yaw = readAngle(face, 'yawAngle', 'headEulerAngleY');
  const pitch = readAngle(face, 'pitchAngle', 'headEulerAngleX');
  const roll = readAngle(face, 'rollAngle', 'headEulerAngleZ');
  const headAngle = Math.round(Math.max(yaw, pitch, roll) * 100) / 100;

  const lookingAway = headAngle > ATTENTION.MAX_HEAD_ANGLE_DEG;
  const attention = round2(1 - (headAngle - FULL_ATTENTION_DEG) / (ZERO_ATTENTION_DEG - FULL_ATTENTION_DEG));

  return {
    attention,
    facePresent: true,
    lookingAway,
    headAngle,
    stress: 0,
    frustration: 0,
    boredom: 0,
    confidence: 1,
  };
}

/** Backward-compatible alias for callers migrating from stressSignal naming. */
export const computeStressFromFace = computeAttentionFromFace;
