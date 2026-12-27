/**
 * M05 — Vision AI: ML Kit face-landmark stress signal
 *
 * Converts on-device face landmarks (from VisionCamera + ML Kit Face Detection)
 * into normalised 0–1 behavioural indicators without storing frames (BR-25).
 *
 * Signals used (per ML Kit capabilities — ML Kit does not expose "frown"):
 *   - facePresent             (is a face detected in the front camera?)
 *   - smilingProbability      (0–1; low smile contributes to stress/frustration)
 *   - leftEyeOpenProbability  (0–1; squinting / prolonged closure)
 *   - rightEyeOpenProbability (0–1)
 *   - headEulerAngleY / X / Z (degrees; looking away or rapid head movement)
 *
 * Sampling rate: 2–5 fps (DEFAULT_SAMPLE_INTERVAL_MS = 250 ms = 4 fps).
 */

export const DEFAULT_SAMPLE_INTERVAL_MS = 250; // 4 fps (within 2–5 fps target)

const clamp01 = (n) => Math.max(0, Math.min(1, Number(n) || 0));
const round2 = (n) => Math.round(clamp01(n) * 100) / 100;

/**
 * Compute { stress, frustration, boredom, confidence } from ML Kit face landmarks.
 *
 * @param {object|null} face     - Current frame's face landmarks (or null if no face visible)
 * @param {object|null} [prev]   - Previous frame's face landmarks (for head-movement delta)
 * @returns {{ stress: number, frustration: number, boredom: number, confidence: number } | null}
 */
export function computeStressFromFace(face, prev = null) {
  // UC-9. No expression data, including a head angle alone, means unknown.
  if (!face || face.facePresent === false ||
      ![face.smilingProbability, face.leftEyeOpenProbability, face.rightEyeOpenProbability]
        .every((value) => Number.isFinite(value) && value >= 0 && value <= 1)) return null;

  const smile = face.smilingProbability;
  const eyeOpen = (face.leftEyeOpenProbability + face.rightEyeOpenProbability) / 2;

  const yaw = Math.abs(Number(face.headEulerAngleY) || 0);   // left/right turn
  const pitch = Math.abs(Number(face.headEulerAngleX) || 0); // up/down tilt
  const roll = Math.abs(Number(face.headEulerAngleZ) || 0);  // side tilt

  const lookingAway = clamp01((Math.max(yaw, pitch, roll) - 12) / 25);
  const lowSmile = clamp01(1 - smile * 1.5);
  const eyeStrain = eyeOpen < 0.45 ? clamp01((0.45 - eyeOpen) / 0.45) : 0;

  let headMotion = 0;
  if (prev && prev.facePresent !== false) {
    const dy = Math.abs((Number(face.headEulerAngleY) || 0) - (Number(prev.headEulerAngleY) || 0));
    const dx = Math.abs((Number(face.headEulerAngleX) || 0) - (Number(prev.headEulerAngleX) || 0));
    headMotion = clamp01((dy + dx - 8) / 25);
  }

  // Weighted combination kept explainable and bounded to [0, 1]
  const stress = round2(
    0.35 * lowSmile +
    0.30 * lookingAway +
    0.20 * eyeStrain +
    0.15 * headMotion,
  );
  const frustration = round2(0.45 * lowSmile + 0.30 * eyeStrain + 0.25 * headMotion);
  const boredom = round2(0.55 * lookingAway + 0.30 * eyeStrain + 0.15 * lowSmile);
  const confidence = round2(Math.max(0.2, 1 - 0.5 * lookingAway));

  return { stress, frustration, boredom, confidence };
}
