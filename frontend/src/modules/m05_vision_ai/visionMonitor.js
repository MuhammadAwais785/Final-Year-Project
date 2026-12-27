import { AppState } from 'react-native';
import { loadConsent, subscribeConsent } from '../m01_onboarding/consentStore';
import { hasCameraPermission } from '../../utils/permissions';
import { createClientId } from '../../utils/helpers';
import { computeStressFromFace, DEFAULT_SAMPLE_INTERVAL_MS } from './stressSignal';

/**
 * M05 — Vision AI: On-device facial stress / emotion indicator monitor.
 *
 * Contract (see m04_speech_ai/README.md §Related AI contracts):
 *   subscribeIndicators(childId, callback, options) → unsubscribe()
 *   callback receives { stress, frustration, boredom, confidence, at }, each 0–1.
 *
 * Privacy & consent rules:
 *   - BR-24: Never start monitoring unless the child's saved consent has `cameraAllowed: true`.
 *     Stop immediately when `unsubscribe()` is called or consent is revoked.
 *   - BR-25: Never store, log, or upload camera frames/images.
 *   - Derived stress summaries may only be prepared for sync when BOTH `cameraAllowed`
 *     and `derivedSyncAllowed` are true in `loadConsent(childId)`.
 */

const clamp01 = (n) => Math.max(0, Math.min(1, Number(n) || 0));

function createVisionMonitor() {
  let prevFace = null;
  let lastPushedAt = 0;
  const activeListeners = new Set();
  let captureSession = null;

  /**
   * Process one ML Kit face-landmark sample from VisionCamera at 2–5 fps.
   * Immediately discards the input landmark object after deriving 0–1 numbers (BR-25).
   *
   * @param {object|null} face
   * @param {Function}    [now=Date.now]
   * @returns {object|null} indicator snapshot if emitted, or null when throttled/no subscribers
   */
  function pushFaceFrame(face, now = Date.now) {
    if (!captureSession) return null;
    const at = now();
    if (lastPushedAt > 0 && at - lastPushedAt < DEFAULT_SAMPLE_INTERVAL_MS) {
      return null;
    }
    if (at - lastPushedAt > 2000) prevFace = null;
    lastPushedAt = at;

    const scores = computeStressFromFace(face, prevFace);
    if (!scores) { prevFace = null; return null; }
    prevFace = { headEulerAngleY: face.headEulerAngleY, headEulerAngleX: face.headEulerAngleX };
    const snapshot = { ...scores, at };
    if (activeListeners.size > 0) {
      activeListeners.forEach((emit) => emit(snapshot));
    }
    return snapshot;
  }

  /**
   * Subscribe to actual observations. Never repeat an old observation to
   * fill a gap or infer a child's mood from an attention gesture.
   * Checks `loadConsent(childId)` before starting (BR-24).
   *
   * @param {string}   childId
   * @param {Function} callback - receives { stress, frustration, boredom, confidence, at }
   * @returns {Function} unsubscribe
   */
  function subscribeIndicators(childId, callback) {
    if (typeof callback !== 'function' || !childId) {
      return () => {};
    }

    let cancelled = false;
    let revision = 0;

    const pause = () => {
      activeListeners.delete(callback);
      if (!activeListeners.size) {
        captureSession = null;
        prevFace = null;
        lastPushedAt = 0;
      }
    };

    const check = async () => {
      const run = ++revision;
      pause();
      if (AppState.currentState === 'background') return;
      try {
        const consent = await loadConsent(childId);
        if (cancelled || run !== revision || consent?.cameraAllowed !== true) return;
        if (!(await hasCameraPermission()) || cancelled || run !== revision) return;
        if (captureSession && captureSession.childId !== childId) return;
        captureSession = captureSession || { childId };
        activeListeners.add(callback);
      } catch {
        if (run === revision) pause();
      }
    };
    const unsubscribe = subscribeConsent(childId, check);
    const state = AppState.addEventListener('change', (value) => {
      if (value === 'active') check();
      else { revision += 1; pause(); }
    });
    check();

    return () => {
      cancelled = true;
      unsubscribe();
      state.remove();
      pause();
    };
  }

  return { subscribeIndicators, pushFaceFrame, getCaptureSession: () => captureSession };
}

export const visionMonitor = createVisionMonitor();
export const subscribeIndicators = (...args) => visionMonitor.subscribeIndicators(...args);

/**
 * Build a derived numeric stress summary event for backend sync (M-08).
 * Returns `null` unless BOTH `cameraAllowed` and `derivedSyncAllowed` are true (BR-24, BR-25).
 * Includes `clientId` so repeated sync attempts remain idempotent.
 *
 * @param {object} opts
 * @param {string} opts.childId
 * @param {string} opts.activity
 * @param {object[]} opts.indicators
 * @param {Function} [opts.now=Date.now]
 * @returns {Promise<{ clientId: string, childId: string, activity: string, avgStress: number, peakStress: number, sampleCount: number, at: number } | null>}
 */
export async function buildStressSummary({ childId, activity, indicators = [], now = Date.now } = {}) {
  if (!childId || !Array.isArray(indicators) || indicators.length === 0) {
    return null;
  }

  const consent = await loadConsent(childId);
  if (consent?.cameraAllowed !== true || consent?.derivedSyncAllowed !== true) {
    return null;
  }

  let sum = 0;
  let peak = 0;
  for (const item of indicators) {
    const s = clamp01(item?.stress);
    sum += s;
    if (s > peak) peak = s;
  }

  const avg = Math.round((sum / indicators.length) * 100) / 100;
  return {
    clientId: createClientId(),
    childId,
    activity: activity ?? null,
    avgStress: avg,
    peakStress: Math.round(peak * 100) / 100,
    sampleCount: indicators.length,
    at: now(),
  };
}
