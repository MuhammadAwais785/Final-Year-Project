import { loadConsent } from '../m01_onboarding/consentStore';
import { createClientId } from '../../utils/helpers';
import { isProbability } from './cameraAdapter';
import { createStressMonitor } from './stressSignal';
import { canUseMood, total, validMood } from '../../../../backend/src/shared/moodPolicy';

// One monitor per active game camera. Head direction drives the Doctor.
// A future model must supply an independent estimate for the same capture.
// The camera adapter supplies no expression estimates.
export function createVisionMonitor({ onSample, onReset, onIndicators }) {
  const stress = createStressMonitor();

  function reset() {
    stress.reset();
    onReset();
  }

  function observe(face, { expression = null, canShare = false } = {}) {
    if (face?.quality !== 'single') {
      reset();
      return;
    }
    const action = onSample(face.yaw, face.at);
    const readings = stress.observe(expression, face.at);
    if (readings) onIndicators?.(readings, canShare);
    return action;
  }

  return { observe, reset };
}

// Reject malformed readings. An unknown value must never count as zero stress.
export function aggregateStress(indicators) {
  if (!Array.isArray(indicators) || !indicators.length) return null;
  let sum = 0;
  let peak = 0;
  for (const item of indicators) {
    if (!isProbability(item?.stress)) return null;
    const { stress } = item;
    sum += stress;
    peak = Math.max(peak, stress);
  }
  return {
    avgStress: Math.round((sum / indicators.length) * 100) / 100,
    peakStress: Math.round(peak * 100) / 100,
    sampleCount: indicators.length,
  };
}

// Recheck permission at save time, even for observations shared at capture.
export async function buildStressSummary({ childId, activity, indicators, sessionClientId, samples, now = Date.now } = {}) {
  const numbers = aggregateStress(indicators);
  if (!childId || !numbers) return null;
  const consent = await loadConsent(childId);
  if (consent?.cameraAllowed !== true || consent.derivedSyncAllowed !== true) return null;
  if (sessionClientId && samples) {
    if (!canUseMood(consent) || samples.version !== consent.version || !validMood(samples.mood)) return null;
    const sampleCount = total(samples.mood);
    return { childId, activity, clientId: createClientId(), sessionClientId, sampleCount,
      mood: samples.mood, consentVersion: samples.version, at: samples.last,
      avgStress: Math.round(samples.sum / sampleCount * 100) / 100, peakStress: Math.round(samples.peak * 100) / 100 };
  }
  return { clientId: createClientId(), childId, activity: activity ?? null, ...numbers, at: now() };
}
