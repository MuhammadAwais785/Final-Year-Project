import { DIFFICULTY } from '../../utils/constants';
import { RECENT_ROUNDS } from '../../../../backend/src/shared/difficultyPolicy';
import { isSoundFocus } from '../../../../backend/src/shared/soundSessions';
import { screeningReview } from '../m03_games/practiceFocus';
import { learningSnapshot } from './learningSnapshot';
import { repeatedMiss } from './learningPath';
import { practiceIds } from '../../../../backend/src/shared/practiceCatalog';
import { isScoredMatch, needsRetry } from '../../../../backend/src/shared/speechScoring';

export { summarizeActivityLevels } from '../../../../backend/src/shared/levelProgress';

// FR-17. Sessions are newest first. A scored retry resolves the word for
// that round. Help and unclear audio leave earlier misses untouched.
export function wordsToReview(sessions, attempts, activity, candidates = [], max = DIFFICULTY.REVIEW_WORDS) {
  const pool = new Set(candidates);
  const rounds = new Map();
  for (const session of sessions ?? []) {
    if (!session || session.partial || isSoundFocus(session) || session.activity !== activity) continue;
    rounds.set(session.clientId, new Map());
    if (rounds.size === RECENT_ROUNDS) break;
  }
  if (!rounds.size || !pool.size || max <= 0) return [];
  for (const answer of attempts ?? []) {
    const round = rounds.get(answer?.sessionClientId);
    if (!round || !pool.has(answer?.promptId)) continue;
    const id = answer.promptId;
    if (isScoredMatch(answer)) round.set(id, true);
    else if (needsRetry(answer.status) && !round.has(id)) round.set(id, false);
  }

  const seen = new Set();
  const review = [];
  for (const round of rounds.values()) {
    for (const [id, correct] of round) {
      if (seen.has(id)) continue;
      seen.add(id);
      if (!correct) review.push(id);
      if (review.length >= max) return review;
    }
  }
  return review;
}

// Read the two collections together, after any pending local save. The
// launcher and Play again share this check and never wait for cloud sync.
export async function readLevel(getPracticeHistory, child, activity) {
  const history = await getPracticeHistory(child._id);
  const { path, sessions, baseline } = await learningSnapshot(child, history);
  const entry = path.plans[activity];
  if (!entry) throw new Error('Unknown game');
  const pool = practiceIds(activity, entry.level, child.age);
  const screening = baseline?.sections && screeningReview(baseline, sessions, history.attempts);
  const missed = wordsToReview(sessions, history.attempts, activity, pool, pool.length);
  // A supported success may resolve today's miss without resolving a pattern.
  const repeated = entry.difficult.filter((item) => repeatedMiss(item) && pool.includes(item.id)).map((item) => item.id);
  // The child may still choose speech or nature. Apply the limit after that choice.
  const review = [...new Set([...repeated, ...missed])];
  return { ...entry, review, screeningIds: screening?.[activity] };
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
