/**
 * M05 — Vision AI: VisionCamera + ML Kit Frame Adapter
 *
 * Optional expression input for visionMonitor.pushFaceFrame(). The Doctor's
 * head-direction source stays independent of this interface.
 *
 * Privacy & performance rules:
 *   - Throttles at DEFAULT_SAMPLE_INTERVAL_MS (250 ms = 4 fps) BEFORE running
 *     ML Kit face detection, saving battery and CPU.
 *   - Extracts only numeric landmark attributes and drops the frame reference
 *     immediately — never saves or uploads frames (BR-25).
 */

import { DEFAULT_SAMPLE_INTERVAL_MS } from './stressSignal';
import { visionMonitor } from './visionMonitor';

/** Extract only numeric ML Kit face attributes; never keep frame objects. */
function extractLandmarkFields(faces) {
  if (!Array.isArray(faces) || faces.length !== 1) {
    return { facePresent: false };
  }
  const f = faces[0];
  return {
    facePresent: true,
    smilingProbability: f?.smilingProbability,
    leftEyeOpenProbability: f?.leftEyeOpenProbability,
    rightEyeOpenProbability: f?.rightEyeOpenProbability,
    headEulerAngleX: f?.headEulerAngleX,
    headEulerAngleY: f?.headEulerAngleY,
    headEulerAngleZ: f?.headEulerAngleZ,
  };
}

/**
 * Create a throttled frame handler for VisionCamera + ML Kit Face Detection.
 *
 * @param {object}   opts
 * @param {Function} opts.detectFaces - (frame) => Promise<Face[]> | Face[]
 * @param {object}   [opts.monitor=visionMonitor]
 * @param {number}   [opts.intervalMs=DEFAULT_SAMPLE_INTERVAL_MS]
 * @param {Function} [opts.now=Date.now]
 */
export function createCameraStressHandler({
  detectFaces,
  monitor = visionMonitor,
  intervalMs = DEFAULT_SAMPLE_INTERVAL_MS,
  now = Date.now,
} = {}) {
  let lastAttemptAt = 0;
  let inFlight = false;
  let disposed = false;

  async function onFrame(frame) {
    if (disposed || inFlight || typeof detectFaces !== 'function' || !frame) {
      return null;
    }

    const session = monitor.getCaptureSession();
    if (!session) return null;
    const t = now();
    if (lastAttemptAt > 0 && t - lastAttemptAt < intervalMs) {
      return null;
    }
    lastAttemptAt = t;
    inFlight = true;

    try {
      const faces = await detectFaces(frame);
      if (disposed || session !== monitor.getCaptureSession()) return null;
      const landmarks = extractLandmarkFields(faces);
      return monitor.pushFaceFrame(landmarks, now);
    } catch (_) {
      return null;
    } finally {
      inFlight = false;
    }
  }

  function dispose() {
    disposed = true;
  }

  return { onFrame, dispose };
}
