import { BREAK } from '../../utils/constants';
import { isProbability, MAX_SAMPLE_GAP } from './cameraAdapter';

// Provisional tuning. Only a future evaluated expression source can supply
// the input. Missing confidence or a missing stress estimate means no data.
export const STRESS_POLICY = Object.freeze({
  minConfidence: 0.7,
  halfLifeMs: 1000,
  maxGapMs: MAX_SAMPLE_GAP,
  windowMs: BREAK.WINDOW_MS,
});

export function createStressMonitor(policy = STRESS_POLICY) {
  let readings = [];
  let indicators = [];

  function reset() {
    if (!readings.length) return;
    readings = [];
    indicators = [];
  }

  function observe(signal, at) {
    if (!signal || !Number.isFinite(at) || signal.at !== at ||
        !isProbability(signal.stress) || !isProbability(signal.confidence) ||
        signal.confidence < policy.minConfidence) {
      reset();
      return null;
    }
    const previous = readings[readings.length - 1];
    if (previous && at <= previous.at) {
      reset();
      return null;
    }
    if (previous && at - previous.at >= policy.maxGapMs) reset();

    // Weight by elapsed time, not frame count. A slower device should use
    // the same decay as a faster device. Keep only numbers in this window.
    const recent = (item) => item.at >= at - policy.windowMs;
    readings = readings.filter(recent);
    readings.push({ at, stress: signal.stress, confidence: signal.confidence });
    let total = 0;
    let weights = 0;
    for (const reading of readings) {
      const weight = reading.confidence * 2 ** ((reading.at - at) / policy.halfLifeMs);
      total += reading.stress * weight;
      weights += weight;
    }

    // M07 owns the sustained threshold. A gap starts a fresh window for it too.
    indicators = indicators.filter(recent);
    indicators.push({ at, stress: total / weights, confidence: signal.confidence,
      ...(signal.emotion ? { emotion: signal.emotion, consentVersion: signal.consentVersion } : {}) });
    return indicators;
  }

  return { observe, reset };
}
