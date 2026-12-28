import { MAX_SAMPLE_GAP } from './cameraAdapter';
import { ATTENTION, headDirection } from './attentionRules';

// Count a clear side turn once, even if the Doctor is busy. A gap cannot
// prove a return. Only a sustained forward view enables a second count.
export function createAttentionHistory() {
  let previous;
  let lastCapture;
  let clear = false;
  let side;
  let since;
  let counted = false;
  const totals = { monitoredMs: 0, reliableMs: 0, turns: 0, waves: 0, pauses: 0 };

  function gap() {
    previous = undefined;
    side = undefined;
    clear = false;
  }

  function sample({ at, quality, yaw }, action) {
    lastCapture = at;
    if (previous !== undefined && (at <= previous || at - previous >= MAX_SAMPLE_GAP)) gap();
    const elapsed = previous === undefined ? 0 : at - previous;
    previous = at;
    totals.monitoredMs += elapsed;
    const reliable = quality === 'single';
    if (clear && reliable) totals.reliableMs += elapsed;
    clear = reliable;
    if (!clear) { side = undefined; return; }
    if (action === 'wave') totals.waves += 1;
    if (action === 'pause') totals.pauses += 1;
    const direction = headDirection(yaw);
    if (direction !== side) {
      side = direction;
      since = at;
    }
    if (side === 0 && at - since >= ATTENTION.forwardMs) counted = false;
    if (side && !counted && at - since >= ATTENTION.turnMs) {
      counted = true;
      totals.turns += 1;
    }
  }

  function finish() {
    return totals.monitoredMs > 0 ? { ...totals, at: lastCapture } : null;
  }
  return { sample, gap, finish };
}
