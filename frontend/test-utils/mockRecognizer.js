import { SPEECH_STATUSES } from '../../backend/src/shared/speechScoring';
import { scoringPolicy } from '../src/modules/m04_speech_ai/speechPolicy';

const simulation = {
  correct: 'recognized', close: 'partial', wrong: 'incorrect', unclear: 'inconclusive', silence: 'no_response',
};

function buildResult(status, { acceptedAnswers = [], language, level, policy }) {
  const other = acceptedAnswers[0] === 'x' ? 'y' : 'x';
  const thresholds = policy ?? scoringPolicy({ language, level, task: level ? 'imitation' : 'word' });
  switch (status) {
    case 'recognized':
      return { heard: acceptedAnswers[0] ?? null, confidence: 0.9, score: Math.max(90, thresholds.correct), status };
    case 'partial':
      return { heard: other, confidence: 0.9, score: thresholds.partial, status };
    case 'incorrect':
      return { heard: other, confidence: 0.8, score: 30, status };
    case 'inconclusive':
      // Simulate an uncertain guess so the UI has to suppress it.
      return { heard: other, confidence: 0.3, score: null, status };
    default:
      return { heard: null, confidence: 0, score: null, status: 'no_response' };
  }
}

// Scripted outcomes and single-use simulations share one cancellable timer.
// Permission is optional and injected. No native code runs in game tests.
export function createMockRecognizer({ script = [], defaultListenMs = 1500, checkPermission } = {}) {
  const queue = [...script];
  let pending = null;
  let permission;

  function settle(run, status) {
    if (run !== pending) return;
    pending = null;
    clearTimeout(run.timer);
    run.resolve(buildResult(status, run.options));
  }

  function cancel() {
    if (pending) settle(pending, 'no_response');
  }

  function recognize(options = {}) {
    cancel();
    const outcome = queue.shift();
    const wait = Math.min(options.listenMs ?? defaultListenMs, defaultListenMs);
    return new Promise((resolve) => {
      const run = { resolve, options };
      pending = run;
      run.timer = setTimeout(() => settle(run, SPEECH_STATUSES.includes(outcome) ? outcome : 'recognized'), wait);
      options.onPhase?.('listening');
      if (checkPermission) {
        permission ??= Promise.resolve().then(checkPermission).catch(() => false);
        permission.then((granted) => { if (!granted) settle(run, 'no_response'); });
      }
    });
  }

  return { recognize, cancel, simulate: (key) => queue.unshift(simulation[key] ?? 'no_response') };
}
