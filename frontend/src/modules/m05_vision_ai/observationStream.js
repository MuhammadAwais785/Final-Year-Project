import { attentionMode } from '../../../../backend/src/shared/attentionPolicy';
import { canUseMood, EMOTIONS } from '../../../../backend/src/shared/moodPolicy';
import { createAttentionHistory } from './attentionHistory';
import { MAX_SAMPLE_GAP, readFaceObservation } from './cameraAdapter';

const UNRELIABLE_MS = 2000;
const STALL_MS = 8000;

// One stream per native start. Its timers, measurements and permission snapshot
// never carry over to a restart, even if the same game still owns the camera.
export function createObservationStream(consent, { onObservation, onReset, onStatus, onSummary, onFailure }) {
  const history = !onSummary || attentionMode(consent) === 'off' ? null : createAttentionHistory();
  const canShare = consent.derivedSyncAllowed === true;
  let closed = false;
  let observing = false;
  let lastAt;
  let gapTimer;
  let stallTimer;
  let unreliableTimer;

  function finish() {
    const totals = history?.finish();
    if (totals) onSummary?.(totals, consent);
  }

  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(gapTimer);
    clearTimeout(stallTimer);
    clearTimeout(unreliableTimer);
    if (!observing) finish();
  }

  // A single bad frame breaks continuity immediately. Only sustained loss
  // changes the on-screen message. A stream of missing faces is still alive.
  function interrupt() {
    if (closed || unreliableTimer != null) return;
    unreliableTimer = setTimeout(() => {
      if (!closed) onStatus('unreliable');
    }, UNRELIABLE_MS);
    onReset();
  }

  function armStall() {
    clearTimeout(stallTimer);
    stallTimer = setTimeout(() => { if (!closed) onFailure(); }, STALL_MS);
  }

  function receive(event) {
    if (closed) return;
    if (event.unavailable) { onFailure(); return; }
    const observation = readFaceObservation(event);
    const { at } = observation;
    const age = Date.now() - at;
    if (!Number.isFinite(at) || age < 0 || age >= MAX_SAMPLE_GAP ||
        (lastAt !== undefined && at <= lastAt)) {
      history?.gap();
      interrupt();
      return;
    }
    if (lastAt !== undefined && at - lastAt >= MAX_SAMPLE_GAP) interrupt();
    if (closed) return;
    const first = lastAt === undefined;
    lastAt = at;
    armStall();
    clearTimeout(gapTimer);
    gapTimer = setTimeout(interrupt, MAX_SAMPLE_GAP - age);

    if (first) onStatus('on');
    if (closed) return;
    if (observation.quality !== 'single') {
      history?.sample(observation);
      interrupt();
      return;
    }
    if (unreliableTimer != null) {
      clearTimeout(unreliableTimer);
      unreliableTimer = undefined;
      onStatus('on');
      if (closed) return;
    }
    // The Doctor can pause and synchronously close the camera inside the
    // callback. Stop capture immediately, then count that last action once.
    observing = true;
    try {
      // Reserved for a separate expression model. Never infer stress from pose,
      // smiles or eye opening. Forward only numbers for this exact capture.
      const signal = event.expression;
      const expression = signal && signal.at === event.at
        ? { at, stress: signal.stress, confidence: signal.confidence } : null;
      if (expression && canUseMood(consent) && EMOTIONS.includes(signal.emotion)) {
        expression.emotion = signal.emotion;
        expression.consentVersion = consent.version;
      }
      const action = onObservation(observation, expression ? { canShare, expression } : { canShare });
      history?.sample(observation, action);
    } finally {
      observing = false;
      if (closed) finish();
    }
  }

  armStall();
  return { receive, close };
}
