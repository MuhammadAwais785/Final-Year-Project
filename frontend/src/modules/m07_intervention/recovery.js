import { MAX_SAMPLE_GAP } from '../m05_vision_ai/cameraAdapter';
import { createStressMonitor } from '../m05_vision_ai/stressSignal';
import { BREAK } from '../../utils/constants';
import { shouldStartBreak } from './shouldStartBreak';

// A new monitor per break keeps the trigger window out of the recovery decision.
export function createRecoveryCheck(startedAt, onPersistent, now = Date.now) {
  const monitor = createStressMonitor();
  let latest = null;
  let persistent = false;
  let shareable = true;

  function reset() {
    monitor.reset();
    latest = null;
  }
  function observe(face, { expression, canShare } = {}) {
    if (persistent) return;
    const age = now() - face.at;
    if (face.quality !== 'single' || face.at <= startedAt || age < 0 || age >= MAX_SAMPLE_GAP) return reset();
    const samples = monitor.observe(expression, face.at);
    if (!samples) return reset();
    if (!canShare) shareable = false;
    latest = samples[samples.length - 1];
    if (shouldStartBreak(samples).startBreak) {
      persistent = true;
      onPersistent();
    }
  }
  function result() {
    let recovery = 'unknown';
    const age = latest && now() - latest.at;
    if (persistent) recovery = 'persistent';
    else if (latest && age >= 0 && age < MAX_SAMPLE_GAP) {
      recovery = latest.stress >= BREAK.STRESS_THRESHOLD ? 'high' : 'lower';
    }
    return { recovery, shareable };
  }
  return { observe, reset, result };
}
