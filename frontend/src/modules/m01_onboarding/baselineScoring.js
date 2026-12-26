import { SPEECH, GAME } from '../../utils/constants';
import { MAX_ATTEMPTS } from './baseline';

export const isScored = ({ result }) => result === 'said' || result === 'incorrect';

export function speechScore(responses) {
  const scored = responses.filter(isScored);
  const correct = scored.filter((r) => r.result === 'said').length;
  return scored.length ? Math.round(100 * correct / scored.length) : null;
}

// Only store derived results. Never spread the recogniser's transcript into a record.
export function scoreAttempt(record, outcome, now = Date.now()) {
  if (record.status !== 'incomplete' || outcome?.error) return record;
  const taskId = record.taskIds[record.responses.length];
  if (!taskId) return record;
  const skip = outcome.status === 'skipped';
  const reliable = Number.isFinite(outcome.confidence) && outcome.confidence >= SPEECH.CONFIDENCE_MIN &&
    Number.isFinite(outcome.score) && outcome.score >= 0 && outcome.score <= 100;
  const correct = reliable && outcome.status === 'recognized';
  if (!skip && !correct && record.attempts < MAX_ATTEMPTS) {
    return { ...record, attempts: record.attempts + 1 };
  }
  let result = 'inconclusive';
  if (skip) result = 'skipped';
  else if (correct) result = 'said';
  else if (reliable && outcome.status === 'incorrect') result = 'incorrect';
  const answer = { taskId, result, attempts: record.attempts };
  if (isScored(answer)) {
    answer.clarity = Math.round(outcome.score);
    if (Number.isInteger(outcome.responseMs) && outcome.responseMs >= 0 && outcome.responseMs <= GAME.LISTEN_MS) {
      answer.responseMs = outcome.responseMs;
    }
  }
  const responses = [...record.responses, answer];
  const done = responses.length === record.taskIds.length;
  return {
    ...record, responses, attempts: 1,
    status: done ? 'complete' : 'incomplete',
    baselineScore: done ? speechScore(responses) : null,
    completedAt: done ? new Date(now).toISOString() : null,
  };
}
