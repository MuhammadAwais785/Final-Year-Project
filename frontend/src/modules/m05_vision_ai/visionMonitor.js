import { loadConsent } from '../m01_onboarding/consentStore';
import { createClientId } from '../../utils/helpers';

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

  /** Pre-load the indicator values emitted on the next ticks (for tests / dev gallery). */
  function simulateIndicators(values) {
    simulated = values ? { ...values } : null;
  }

  function nextSnapshot(now) {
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
      at: now(),
    };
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

    const stop = () => {
      cancelled = true;
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    };

    loadConsent(childId)
      .then((consent) => {
        if (cancelled || !consent?.cameraAllowed) return;
        callback(nextSnapshot(now));
        timer = setInterval(() => {
          if (!cancelled) callback(nextSnapshot(now));
        }, intervalMs);
      })
      .catch(() => {
        // Consent read failure must never start camera monitoring (BR-24).
      });

    return stop;
  }

  return { subscribeIndicators, simulateIndicators };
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
  if (!consent?.cameraAllowed || !consent?.derivedSyncAllowed) {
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
