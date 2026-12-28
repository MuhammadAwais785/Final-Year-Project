import { DIFFICULTY } from '../../utils/constants';
import { summarizeActivityLevels } from '../../../../backend/src/shared/levelProgress';
import { practiceIds } from '../../../../backend/src/shared/practiceCatalog';
import { isScoredMatch, needsRetry } from '../../../../backend/src/shared/speechScoring';

export { summarizeActivityLevels };

/**
 * Words to practise again (FR-17): prompts of this activity that the child did not get right in a recent round,
 * and has not got right since. Most recent first, at most `max`. Uses only saved metadata (BR-20).
 * @param {object[]} sessions - newest-first sessions from sessionStore.getSessions(childId)
 * @param {object[]} attempts - attempts from the same getPracticeHistory snapshot
 * @param {string}   activity - ACTIVITIES id
 * @param {string[]} candidates - prompt ids that may be used in the new round (the current level's items)
 */
export function wordsToReview(sessions = [], attempts = [], activity, candidates = [], max = DIFFICULTY.REVIEW_WORDS) {
  const pool = new Set(candidates);
  const recent = (sessions || []).filter((s) => s && !s.partial && s.activity === activity).slice(0, 5);
  const done = new Set(); // got right in a newer round, or already chosen
  const review = [];
  for (const s of recent) {
    const own = (attempts || []).filter((a) => a && a.sessionClientId === s.clientId && pool.has(a.promptId));
    const right = new Set(own.filter(isScoredMatch).map((a) => a.promptId));
    for (const a of own) {
      // Help and unclear audio neither introduce a miss nor erase a previous one.
      if (!needsRetry(a.status)) continue;
      if (!right.has(a.promptId) && !done.has(a.promptId) && review.length < max) review.push(a.promptId);
      done.add(a.promptId);
    }
    right.forEach((id) => done.add(id));
  }
  return review;
}

// Read the two collections together, after any pending local save. The
// launcher and Play again share this check and never wait for cloud sync.
export async function readLevel(getPracticeHistory, child, activity) {
  const childId = child._id;
  const history = await getPracticeHistory(childId);
  const entry = summarizeActivityLevels({ ...history, childId, age: child.age })
    .find((row) => row.activity === activity);
  if (!entry) throw new Error('Unknown game');
  const pool = practiceIds(activity, entry.level, child.age);
  const review = wordsToReview(history.sessions.filter((s) => s.childId === childId), history.attempts, activity, pool);
  return { ...entry, review };
}

// Keep at least two of the usual six slots for a child's missing targets.
// The first round preserves the existing topic, colour and baseline order.
export function includePending(ordered, size, priority) {
  if (!priority) return ordered;
  const remaining = ordered.filter((id) => priority[id] !== undefined)
    .sort((a, b) => priority[a] - priority[b]);
  const reserved = remaining.slice(0, Math.ceil(size / 3));
  if (!reserved.length) return ordered;
  return [...reserved, ...ordered.filter((id) => !reserved.includes(id))];
}
