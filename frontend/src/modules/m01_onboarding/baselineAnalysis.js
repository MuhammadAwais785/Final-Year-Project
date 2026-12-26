import { scoreOf } from './baseline';
import { AREA_OF_TASK, NAMING_AREAS } from './baselineChecklist';
import { speechMap } from './speechMap';
import { isScored } from '../../../../backend/src/shared/baselinePolicy';

export function summariseBaseline(record) {
  if (!record) return null;
  const map = speechMap(record);
  if (map) return map;
  const responses = Array.isArray(record.responses) ? record.responses : [];
  const named = responses.filter((r) => r.result === 'said').length;
  const skipped = responses.filter((r) => r.result === 'skipped').length;
  const attempted = responses.length - skipped;
  const areas = NAMING_AREAS.map((skill) => {
    const items = responses.filter((r) => AREA_OF_TASK[r.taskId] === skill && r.result !== 'skipped');
    return { skill, named: items.filter((r) => r.result === 'said').length, attempted: items.length };
  });
  const stored = record.baselineScore;
  const fallback = Number.isInteger(stored) && stored >= 0 && stored <= 100 ? stored : null;
  return {
    date: new Date(record.completedAt),
    score: responses.length ? scoreOf(responses) : fallback,
    named, attempted, skipped, notYet: attempted - named, responses, areas,
  };
}

function sameTasks(a, b) {
  return a.length === b.length && a.every((id) => b.includes(id));
}

// Compare displayed scores in percentage points, preserving zero and excluding skips.
export function compareBaselines(history) {
  const [current, prior] = history;
  const latest = summariseBaseline(current);
  const previous = summariseBaseline(prior);
  const comparison = { latest, previous, change: null, differentAttempts: false };
  if (!previous) return { ...comparison, reason: 'first' };
  if (latest.score == null || previous.score == null) return { ...comparison, reason: 'unscored' };
  if (!current.checklistVersion || current.checklistVersion !== prior.checklistVersion ||
    !sameTasks(current.taskIds || [], prior.taskIds || [])) {
    return { ...comparison, reason: 'changed' };
  }
  const attempted = (summary) => summary.responses
    .filter((r) => summary.sections ? isScored(r) : r.result !== 'skipped').map((r) => r.taskId);
  return {
    ...comparison,
    change: latest.score - previous.score,
    differentAttempts: !sameTasks(attempted(latest), attempted(previous)),
  };
}
