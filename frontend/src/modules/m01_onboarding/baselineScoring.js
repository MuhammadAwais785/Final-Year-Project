import { SPEECH, GAME } from '../../utils/constants';
import { isScored, speechBreakdown } from '../../../../backend/src/shared/baselinePolicy';
import { appendAnswer, currentTaskId, MAX_ATTEMPTS } from './baseline';

const speechScore = (responses) => speechBreakdown(responses).score;

// Only store derived results. Never spread the recogniser's transcript into a record.
export function scoreAttempt(record, outcome, now = Date.now()) {
  if (record.status !== 'incomplete' || outcome?.error) return record;
  const taskId = currentTaskId(record);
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
  // The screening checklist stores a binary result plus the measured clarity.
  else if (reliable && (outcome.status === 'incorrect' || outcome.status === 'partial')) result = 'incorrect';
  const answer = { taskId, result, attempts: record.attempts };
  if (isScored(answer)) {
    answer.clarity = Math.round(outcome.score);
    if (Number.isInteger(outcome.responseMs) && outcome.responseMs >= 0 && outcome.responseMs <= GAME.LISTEN_MS) {
      answer.responseMs = outcome.responseMs;
    }
  }
  return appendAnswer(record, answer, speechScore, now);
}
