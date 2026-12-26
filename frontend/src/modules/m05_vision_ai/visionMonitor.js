import { AppState } from 'react-native';
import { loadConsent, subscribeConsent } from '../m01_onboarding/consentStore';
import { hasCameraPermission } from '../../utils/permissions';
import { ATTENTION } from '../../utils/constants';
import { createClientId } from '../../utils/helpers';
import { computeAttentionFromFace, DEFAULT_SAMPLE_INTERVAL_MS } from './stressSignal';

/**
 * M05 — Vision AI: On-device attention & vision indicator monitor.
 *
 * Contract (see m04_speech_ai/README.md §Related AI contracts):
 *   subscribeIndicators(childId, callback, options) → unsubscribe()
 *   callback receives { attention, facePresent, lookingAway, lookedAway, awayDurationMs,
 *     headAngle, stress, frustration, boredom, confidence, at }.
 *
 * Privacy & consent rules:
 *   - BR-24: Never start monitoring unless the child's saved consent has `cameraAllowed: true`
 *     and OS camera permission is granted. Stop immediately on revoke or background.
 *   - BR-25: Never store, log, or upload camera frames/images.
 *   - Derived stress summaries may only be prepared for sync when BOTH `cameraAllowed`
 *     and `derivedSyncAllowed` are true in `loadConsent(childId)`.
 */

const clamp01 = (n) => Math.max(0, Math.min(1, Number(n) || 0));

function createVisionMonitor() {
  let simulated = null;
  let lastPushedAt = 0;
  let awaySince = null;
  let latestCameraSnapshot = null;
  const activeListeners = new Set();
  let captureSession = null;

  /** Pre-load simulated indicator values for tests / dev gallery. */
  function simulateIndicators(values) {
    simulated = values ? { ...values } : null;
  }

  function nextSnapshot(now) {
    const t = now();
    if (!simulated && latestCameraSnapshot && t - latestCameraSnapshot.at <= 2000) {
      return { ...latestCameraSnapshot, at: t };
    }
    const base = simulated ?? {
      attention: 1,
      facePresent: true,
      lookingAway: false,
      lookedAway: false,
      awayDurationMs: 0,
      headAngle: 0,
      stress: 0.15,
      frustration: 0.1,
      boredom: 0.1,
      confidence: 0.85,
    };
    return {
      attention: typeof base.attention === 'number' ? clamp01(base.attention) : 1,
      facePresent: base.facePresent !== false,
      lookingAway: Boolean(base.lookingAway),
      lookedAway: Boolean(base.lookedAway),
      awayDurationMs: Number(base.awayDurationMs) || 0,
      headAngle: base.headAngle ?? 0,
      stress: clamp01(base.stress),
      frustration: clamp01(base.frustration),
      boredom: clamp01(base.boredom),
      confidence: clamp01(base.confidence),
      at: t,
    };
  }

  /**
   * Process one ML Kit face sample (presence + head angles only) at 2–5 fps.
   * Tracks continuous away duration and emits `lookedAway: true` after > 5s (FR-4).
   * Immediately discards the input object after deriving numbers (BR-25).
   *
   * @param {object|null} face
   * @param {Function}    [now=Date.now]
   * @returns {object|null} indicator snapshot if emitted, or null when throttled/inactive
   */
  function pushFaceFrame(face, now = Date.now) {
    if (!captureSession) return null;
    const at = now();
    if (lastPushedAt > 0 && at - lastPushedAt < DEFAULT_SAMPLE_INTERVAL_MS) {
      return null;
    }
    lastPushedAt = at;

    const metrics = computeAttentionFromFace(face);
    let awayDurationMs = 0;
    if (metrics.lookingAway) {
      if (awaySince === null) awaySince = at;
      awayDurationMs = Math.max(0, at - awaySince);
    } else {
      awaySince = null;
    }
    const lookedAway = awayDurationMs > ATTENTION.LOOKED_AWAY_MS;

    const snapshot = {
      ...metrics,
      awayDurationMs,
      lookedAway,
      at,
    };
    latestCameraSnapshot = snapshot;
    if (activeListeners.size > 0) {
      activeListeners.forEach((emit) => emit(snapshot));
    }
    return snapshot;
  }

  /**
   * Subscribe to periodic on-device attention/indicator snapshots.
   * Checks `loadConsent(childId)` and `hasCameraPermission()` before starting (BR-24).
   *
   * @param {string}   childId
   * @param {Function} callback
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
        awaySince = null;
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
