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
  let simulated = null;
  let prevFace = null;
  let lastPushedAt = 0;
  let latestCameraSnapshot = null;
  const activeListeners = new Set();
  let captureSession = null;

  /** Pre-load the indicator values emitted on the next ticks (for tests / dev gallery). */
  function simulateIndicators(values) {
    simulated = values ? { ...values } : null;
  }

  function nextSnapshot(now) {
    const t = now();
    // Use the latest camera-derived snapshot while live frames are arriving (within 2s)
    if (!simulated && latestCameraSnapshot && t - latestCameraSnapshot.at <= 2000) {
      return { ...latestCameraSnapshot, at: t };
    }
    const base = simulated ?? {
      stress: 0.15,
      frustration: 0.1,
      boredom: 0.1,
      confidence: 0.85,
    };
    return {
      stress: clamp01(base.stress),
      frustration: clamp01(base.frustration),
      boredom: clamp01(base.boredom),
      confidence: clamp01(base.confidence),
      at: t,
    };
  }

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
    lastPushedAt = at;

    const scores = computeStressFromFace(face, prevFace);
    prevFace = face ? { ...face } : null;

    const snapshot = { ...scores, at };
    latestCameraSnapshot = snapshot;
    if (activeListeners.size > 0) {
      activeListeners.forEach((emit) => emit(snapshot));
    }
    return snapshot;
  }

  /**
   * Subscribe to periodic on-device emotion/stress snapshots.
   * Checks `loadConsent(childId)` before starting (BR-24).
   *
   * @param {string}   childId
   * @param {Function} callback - receives { stress, frustration, boredom, confidence, at }
   * @param {object}   [options]
   * @param {number}   [options.intervalMs=2000]
   * @param {Function} [options.now=Date.now]
   * @returns {Function} unsubscribe
   */
  function subscribeIndicators(childId, callback, { intervalMs = 2000, now = Date.now } = {}) {
    if (typeof callback !== 'function' || !childId) {
      return () => {};
    }

    let cancelled = false;
    let timer = null;
    let revision = 0;

    const pause = () => {
      activeListeners.delete(callback);
      if (!activeListeners.size) {
        captureSession = null;
        prevFace = null;
        latestCameraSnapshot = null;
        lastPushedAt = 0;
      }
      if (timer) {
        clearInterval(timer);
        timer = null;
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
        timer = setInterval(() => callback(nextSnapshot(now)), intervalMs);
        callback(nextSnapshot(now));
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

  return { subscribeIndicators, simulateIndicators, pushFaceFrame, getCaptureSession: () => captureSession };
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
