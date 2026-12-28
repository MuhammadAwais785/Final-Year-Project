import { SCORED_STATUSES } from '../../../../../backend/src/shared/speechScoring';

// One explicitly authorised development round. No recorder, persistence or API.
export const LABELS = [...SCORED_STATUSES].reverse().concat('silence', 'skip');
const IDLE = { phase: 'idle' };
const WINDOW_MS = 10 * 60 * 1000;

export function createSpeechCheck({ now = Date.now, clock = () => global.performance.now() } = {}) {
  const listeners = new Set();
  let state = IDLE;
  let current = null;
  let link = 'unknown';
  const publish = (next) => {
    state = next;
    listeners.forEach((notify) => notify());
  };

  function clear() {
    current = null;
    if (state !== IDLE) publish(IDLE);
  }

  function arm(room) {
    if (state !== IDLE || !['quiet', 'noisy'].includes(room)) return;
    link = 'unknown';
    publish({
      phase: 'armed', room, expires: now() + WINDOW_MS, rows: [],
      failures: 0, interruptions: 0, network: 'unknown',
    });
  }

  function finish(expired = false) {
    if (!state.expires) return;
    current = null;
    publish({ ...state, expires: null, phase: 'review', expired });
  }

  function network({ isConnected }) {
    link = isConnected === true ? 'connected' : isConnected === false ? 'offline' : 'unknown';
    if (state.phase === 'playing' && link !== state.network && state.network !== 'mixed') {
      publish({ ...state, network: 'mixed' });
    }
  }

  function begin(policy) {
    if (!state.expires) return null;
    if (now() >= state.expires) {
      finish(true);
      return null;
    }
    if (state.phase === 'armed') {
      publish({ ...state, phase: 'playing', policy, network: link });
    }
    // Each new round owns a different immutable policy, even on Play again.
    if (state.policy !== policy) {
      finish();
      return null;
    }

    let endedAt = null;
    const trial = {};
    current = trial;
    const live = () => current === trial && now() < state.expires;
    const count = (field) => {
      if (!live()) return;
      current = null;
      publish({ ...state, [field]: state[field] + 1 });
    };

    return {
      onSpeechEnd(ms) { if (live()) endedAt = ms; },
      failed: () => count('failures'),
      interrupted: () => count('interruptions'),
      answer({ promptId, status, score, judgedBy }) {
        if (!live()) return undefined;
        current = null;
        if (judgedBy === 'parent') return undefined;
        // Copy only allowlisted game metadata. A missing frame stays untimed.
        const row = { promptId, status, score, delayMs: null };
        current = row;
        publish({ ...state, rows: [...state.rows, row] });
        return () => {
          if (current !== row || now() >= state.expires) return;
          current = null;
          if (!Number.isFinite(endedAt) || status === 'no_response') return;
          const delayMs = clock() - endedAt;
          if (!Number.isFinite(delayMs) || delayMs < 0) return;
          publish({ ...state, rows: [...state.rows.slice(0, -1), { ...row, delayMs }] });
        };
      },
    };
  }

  function label(index, expected) {
    if (state.phase !== 'review' || !state.rows[index] || !LABELS.includes(expected)) return;
    const rows = state.rows.map((row, i) => i === index ? { ...row, expected } : row);
    publish({ ...state, rows });
  }

  function reveal() {
    if (state.phase !== 'review' || !state.rows.length || state.rows.some((row) => !row.expected)) return;
    publish({ ...state, phase: 'results' });
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    snapshot: () => state,
    arm, clear, network, begin, finish, label, reveal,
  };
}
