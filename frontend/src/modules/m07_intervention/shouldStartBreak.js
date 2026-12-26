/**
 * M07 — Trigger: shouldStartBreak
 *
 * Decides whether the child needs a calming break based on:
 *   1. Sustained vision stress indicators from M05 (BR-27, FR-15), OR
 *   2. Game attempt frustration signals when camera is off (proposed SRS CR for FR-19):
 *      - `BREAK.NO_RESPONSE_STREAK` (3) consecutive `no_response` attempts, OR
 *      - `BREAK.WRONG_STREAK` (4) consecutive `incorrect` attempts.
 *
 * Usage (called by AppNavigator / game screens):
 *   const { startBreak, stressedActivity } = shouldStartBreak(recentIndicators, currentActivity, recentAttempts);
 *   if (startBreak) navigate('CalmingBreak', { stressedActivity });
 *
 * @param {object[]} recentIndicators - [{ stress, at, ... }]
 * @param {string}   currentActivity  - ACTIVITIES id (e.g. ACTIVITIES.OBJECT_NAMING)
 * @param {object[]} [recentAttempts] - attemptLog entries [{ status, ... }], oldest first
 * @returns {{ startBreak: boolean, stressedActivity: string|null }}
 */

import { BREAK } from '../../utils/constants';

function trailingStatusCount(attempts, targetStatus) {
  let count = 0;
  for (let i = attempts.length - 1; i >= 0; i--) {
    const status = attempts[i]?.status;
    if (status === 'inconclusive') continue; // BR-22: inconclusive never breaks or counts as wrong
    if (status !== targetStatus) break;
    count += 1;
  }
  return count;
}

/** True when recent game attempts show sustained silence (3x) or consecutive wrong answers (4x). */
export function hasAttemptBreakTrigger(recentAttempts = []) {
  if (!Array.isArray(recentAttempts) || recentAttempts.length === 0) return false;
  return (
    trailingStatusCount(recentAttempts, 'no_response') >= BREAK.NO_RESPONSE_STREAK ||
    trailingStatusCount(recentAttempts, 'incorrect') >= BREAK.WRONG_STREAK
  );
}

export function shouldStartBreak(recentIndicators = [], currentActivity = null, recentAttempts = []) {
  if (hasAttemptBreakTrigger(recentAttempts)) {
    return { startBreak: true, stressedActivity: currentActivity };
  }

  // No indicator data yet
  if (!recentIndicators || recentIndicators.length === 0) {
    return { startBreak: false, stressedActivity: null };
  }

  const windowMs  = BREAK.WINDOW_MS;        // e.g. 10 000 ms
  const threshold = BREAK.STRESS_THRESHOLD; // e.g. 0.65

  const sorted  = [...recentIndicators].sort((a, b) => a.at - b.at);
  const now     = sorted[sorted.length - 1].at;
  const cutoff  = now - windowMs;

  // Only look at indicators inside the window
  const window = sorted.filter((r) => r.at >= cutoff);

  if (window.length < BREAK.MIN_SAMPLES) {
    // Not enough data yet — don't trigger
    return { startBreak: false, stressedActivity: null };
  }

  // The samples must cover most of the window, not just a short burst
  const span = now - window[0].at;
  if (span < BREAK.WINDOW_MS * BREAK.MIN_SPAN_RATIO) return { startBreak: false, stressedActivity: null };

  // All samples in the window must be above the threshold (sustained, not a spike)
  const allAbove = window.every((r) => r.stress >= threshold);

  if (allAbove) {
    return { startBreak: true, stressedActivity: currentActivity };
  }

  return { startBreak: false, stressedActivity: null };
}
