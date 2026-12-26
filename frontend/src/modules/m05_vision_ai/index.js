/**
 * M05 — Vision AI: public entry point
 *
 * Exports consent-gated attention & vision monitoring (`subscribeIndicators`,
 * `visionMonitor`, `CameraAttentionSensor`, `buildStressSummary`),
 * ML Kit face-angle attention calculation (`computeAttentionFromFace`), and
 * VisionCamera adapter (`createCameraAttentionHandler`).
 *
 * Privacy (BR-24, BR-25):
 *   - Only runs when `consent.cameraAllowed === true` and OS camera permission is granted.
 *   - Stress summary events are only generated when both `cameraAllowed` and
 *     `derivedSyncAllowed` are true.
 *   - Camera frames/images are never saved, logged, or uploaded.
 */

export { visionMonitor, subscribeIndicators, buildStressSummary } from './visionMonitor';
export { computeAttentionFromFace, computeStressFromFace, DEFAULT_SAMPLE_INTERVAL_MS } from './stressSignal';
export { createCameraStressHandler, createCameraAttentionHandler, extractFaceAngles } from './cameraAdapter';
export { default as CameraAttentionSensor } from './CameraAttentionSensor';
