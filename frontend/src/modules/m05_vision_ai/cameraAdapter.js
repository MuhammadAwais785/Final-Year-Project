/**
 * M05 — Vision AI: VisionCamera + ML Kit Frame Adapter
 *
 * Bridges `<Camera>` (front camera only, attached on game screens with Fasih)
 * to `visionMonitor.pushFaceFrame()`.
 *
 * Privacy & performance rules:
 *   - Throttles at DEFAULT_SAMPLE_INTERVAL_MS (250 ms = 4 fps) BEFORE running
 *     ML Kit face detection, saving battery and CPU.
 *   - Extracts ONLY face presence and head angles (yaw/pitch/roll), dropping
 *     every frame reference immediately — never saves or uploads frames (BR-25).
 */

import { DEFAULT_SAMPLE_INTERVAL_MS } from './stressSignal';
import { visionMonitor } from './visionMonitor';

/** Extract only face presence and head orientation angles; drop all other frame data. */
export function extractFaceAngles(faces) {
  if (!Array.isArray(faces) || faces.length === 0) {
    return { facePresent: false };
  }
  const f = faces[0];
  return {
    facePresent: true,
    yawAngle: f?.yawAngle ?? f?.headEulerAngleY ?? 0,
    pitchAngle: f?.pitchAngle ?? f?.headEulerAngleX ?? 0,
    rollAngle: f?.rollAngle ?? f?.headEulerAngleZ ?? 0,
  };
}

/**
 * Create a throttled frame/face handler for VisionCamera + ML Kit Face Detection.
 *
 * @param {object}   [opts]
 * @param {Function} [opts.detectFaces] - (frame) => Promise<Face[]> | Face[] (optional when using onFaces)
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

  /** Process ML Kit faces array already produced by `<Camera faceDetectionCallback />`. */
  function onFaces(faces) {
    if (disposed || !monitor.getCaptureSession()) return null;
    const t = now();
    if (lastAttemptAt > 0 && t - lastAttemptAt < intervalMs) {
      return null;
    }
    lastAttemptAt = t;
    return monitor.pushFaceFrame(extractFaceAngles(faces), now);
  }

  /** Process a raw VisionCamera frame using an injected `detectFaces(frame)` plugin. */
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
      return monitor.pushFaceFrame(extractFaceAngles(faces), now);
    } catch (_) {
      return null;
    } finally {
      inFlight = false;
    }
  }

  function dispose() {
    disposed = true;
  }

  return { onFrame, onFaces, dispose };
}

export const createCameraAttentionHandler = createCameraStressHandler;
