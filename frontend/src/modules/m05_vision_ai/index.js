/**
 * M05 — Vision AI: public entry point
 *
 * Exports `subscribeIndicators`, `visionMonitor`, and `buildStressSummary`.
 * The optional head-direction stream only drives the Doctor's gestures.
 * A future expression detector must supply its own observations.
 *
 * Privacy (BR-24, BR-25):
 *   - Only runs when `consent.cameraAllowed === true` (via `loadConsent(childId)`).
 *   - Stress summary events are only generated when both `cameraAllowed` and
 *     `derivedSyncAllowed` are true.
 *   - Camera frames/images are never saved, logged, or uploaded.
 */

export { visionMonitor, subscribeIndicators, buildStressSummary } from './visionMonitor';
export { computeStressFromFace, DEFAULT_SAMPLE_INTERVAL_MS } from './stressSignal';
export { createCameraStressHandler } from './cameraAdapter';
export { subscribeHeadPose } from './headPoseSource';
