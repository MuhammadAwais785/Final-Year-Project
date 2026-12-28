// Only this allow-list crosses into game logic. Never retain the native event.
export const DEFAULT_SAMPLE_INTERVAL_MS = 250;
export const MAX_SAMPLE_GAP = 900;
const FRONTAL_YAW = 18; // ML Kit smile and eye classification range, in degrees.

const angle = (value, limit) => Number.isFinite(value) && Math.abs(value) <= limit ? value : null;
export const isProbability = (value) => Number.isFinite(value) && value >= 0 && value <= 1;

export function readFaceObservation(event) {
  const { faceState } = event;
  // NSDate supplies fractional milliseconds. Use the same units as Date.now(),
  // Android and the integer duration columns before calculating any intervals.
  const at = Number.isFinite(event.at) ? Math.floor(event.at) : NaN;
  if (faceState === 'missing' || faceState === 'multiple') return { at, quality: faceState };
  const yaw = angle(event.yaw, 90);
  // Older native installs supply just yaw for a single face.
  if (yaw === null || (faceState !== undefined && faceState !== 'single')) {
    return { at, quality: 'unclear' };
  }

  const frontal = Math.abs(yaw) <= FRONTAL_YAW;
  const probability = (value) => frontal && isProbability(value) ? value : null;
  return {
    at, quality: 'single', yaw,
    pitch: angle(event.pitch, 90), roll: angle(event.roll, 180),
    smile: probability(event.smile),
    leftEyeOpen: probability(event.leftEyeOpen),
    rightEyeOpen: probability(event.rightEyeOpen),
  };
}
