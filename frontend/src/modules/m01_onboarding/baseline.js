import { createClientId } from '../../utils/helpers';
import { MAX_ATTEMPTS, nextScreeningAt } from '../../../../backend/src/shared/baselinePolicy';

export { MAX_ATTEMPTS, nextScreeningAt };

export function createBaseline(childId, checklist, now = Date.now()) {
  return {
    baselineId: createClientId(),
    childId,
    checklistVersion: checklist.version,
    taskIds: checklist.tasks.map((t) => t.id),
    responses: [],
    attempts: 1, // attempt number on the current task
    baselineScore: null,
    status: 'incomplete',
    startedAt: new Date(now).toISOString(),
    completedAt: null,
  };
}

export const currentTaskId = (b) => (b.status === 'complete' ? null : b.taskIds[b.responses.length]);
export const progressPercent = (b) => Math.round((100 * b.responses.length) / b.taskIds.length);

/**
 * Score = share of attempted tasks the child said (0–100). Skipped tasks are left out
 * (the parent chose not to ask); inconclusive tasks count as not yet said.
 */
export function scoreOf(responses) {
  const attempted = responses.filter((r) => r.result !== 'skipped');
  if (attempted.length === 0) return null;
  return Math.round((100 * attempted.filter((r) => r.result === 'said').length) / attempted.length);
}

// Both checklists advance one task at a time. Each version supplies its own scoring rule.
export function appendAnswer(b, answer, score, now) {
  const responses = [...b.responses, answer];
  const done = responses.length === b.taskIds.length;
  return {
    ...b,
    responses,
    attempts: 1,
    status: done ? 'complete' : 'incomplete',
    baselineScore: done ? score(responses) : null,
    completedAt: done ? new Date(now).toISOString() : null,
  };
}

function answer(b, result, now) {
  const taskId = currentTaskId(b);
  if (taskId === undefined || taskId === null) return b;
  return appendAnswer(b, { taskId, result, attempts: b.attempts }, scoreOf, now);
}

/** The parent heard the child say the word. */
export const recordSaid = (b, now = Date.now()) => answer(b, 'said', now);

/** Ask again; after the 3rd unsuccessful attempt the task is inconclusive (BR-5). */
export const recordTryAgain = (b, now = Date.now()) =>
  b.attempts >= MAX_ATTEMPTS ? answer(b, 'inconclusive', now) : { ...b, attempts: b.attempts + 1 };

export const recordSkip = (b, now = Date.now()) => answer(b, 'skipped', now);

/** BR-6: a full re-assessment only once every 30 days after the last completed one. */
export function canStartNewBaseline(lastCompleted, now = Date.now()) {
  if (!lastCompleted?.completedAt) return true;
  return now >= nextScreeningAt(lastCompleted);
}
