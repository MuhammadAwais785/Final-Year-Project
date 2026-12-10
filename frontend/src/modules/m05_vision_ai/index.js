/**
 * M05 — Vision AI: public entry point
 *
 * Exports `subscribeIndicators`, `visionMonitor`, and `buildStressSummary`.
 * Currently backed by a consent-gated mock stream until the on-device
 * VisionCamera + TFLite/MediaPipe model is integrated.
 *
 * Privacy (BR-24, BR-25):
 *   - Only runs when `consent.cameraAllowed === true` (via `loadConsent(childId)`).
 *   - Stress summary events are only generated when both `cameraAllowed` and
 *     `derivedSyncAllowed` are true.
 *   - Camera frames/images are never saved, logged, or uploaded.
 */

export { visionMonitor, subscribeIndicators, buildStressSummary, createStressSessionTracker } from './visionMonitor';
export { computeStressFromFace, DEFAULT_SAMPLE_INTERVAL_MS } from './stressSignal';
export { createCameraStressHandler } from './cameraAdapter';
