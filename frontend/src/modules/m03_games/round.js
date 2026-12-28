// Pure game-round logic shared by all speech games (UC-5). No React, no storage.
import { attemptScore, independentEvidence, needsRetry } from '../../../../backend/src/shared/speechScoring';
import { STREAK_LENGTH } from '../../../../backend/src/shared/trophyPolicy';
import { GAME } from '../../utils/constants';

function shuffle(items, random) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// BR-15: every id is used once before any repeats; a new cycle never starts with the id that just ended the last one.
export function pickPrompts(ids, count, random = Math.random, avoid, order) {
  const picked = [];
  while (picked.length < count && ids.length > 0) {
    const shuffled = shuffle(ids, random);
    const cycle = order ? order(shuffled, count - picked.length) : shuffled;
    const last = picked.length ? picked[picked.length - 1] : avoid; // first pick avoids the previous round's last prompt
    if (cycle.length > 1 && cycle[0] === last) {
      [cycle[0], cycle[1]] = [cycle[1], cycle[0]];
    }
    picked.push(...cycle.slice(0, count - picked.length));
  }
  return picked;
}

/**
 * Puts review words (FR-17) into the part of the round not reached yet, from the end, so the prompt on screen never changes.
 * Words already in the round are not added twice; the round keeps its length.
 */
export function withReview(state, reviewIds = []) {
  const review = new Set(reviewIds);
  const add = [...review].filter((id) => !state.promptIds.includes(id));
  if (state.finished || add.length === 0) return state;
  const promptIds = [...state.promptIds];
  let changed = false;
  for (let i = promptIds.length - 1; i > state.index && add.length > 0; i--) {
    if (review.has(promptIds[i])) continue;
    promptIds[i] = add.shift();
    changed = true;
  }
  return changed ? { ...state, promptIds } : state;
}

export function createRound(promptIds) {
  return {
    promptIds: [...promptIds],
    index: 0,
    firstTryRun: 0,
    attempts: 0,
    consecutiveFails: 0,
    hintLevel: 0,
    results: [],
    attemptLog: [],
    finished: promptIds.length === 0,
  };
}

export function currentPromptId(state) {
  return state.finished ? null : state.promptIds[state.index];
}

function advance(state, result) {
  const index = state.index + 1;
  return {
    ...state,
    index,
    attempts: 0,
    consecutiveFails: 0,
    hintLevel: 0,
    results: [...state.results, result],
    finished: index >= state.promptIds.length,
  };
}

// BR-13. Only a real miss advances the ladder. An unclear recording leaves it
// alone, and a missing clue must never reduce the reward for a later answer.
function retryAfterMiss(state, cfg) {
  const consecutiveFails = state.consecutiveFails + 1;
  const level = Math.min(consecutiveFails - cfg.HINT_AFTER_FAILS + 1, cfg.MAX_HINT_LEVEL);
  const retry = { ...state, consecutiveFails };
  if (level < 1 || cfg.hasHint?.(level) === false) {
    return { state: retry, feedback: 'try_again' };
  }
  return { state: { ...retry, hintLevel: level }, feedback: 'hint' };
}

// A retry, hint or assisted answer starts a fresh run. The same evidence
// rule as mastery applies here. A bonus cannot unlock a level.
function decideTurn(state, answer, cfg) {
  const { status } = answer;
  const promptId = currentPromptId(state);
  const attempts = state.attempts + 1;
  const independent = attempts === 1 && independentEvidence({ ...answer, hintLevel: state.hintLevel }) === 1;
  const firstTryRun = independent ? state.firstTryRun + 1 : 0;
  const base = { ...state, attempts, firstTryRun };

  if (status === 'recognized') {
    const hinted = state.hintLevel > 0;
    const bonus = firstTryRun > 0 && firstTryRun % STREAK_LENGTH === 0 ? 1 : 0;
    const result = {
      promptId,
      outcome: hinted ? 'correct_with_hint' : 'correct',
      stars: hinted ? cfg.STARS_WITH_HINT : cfg.STARS_CORRECT + bonus,
      attempts,
    };
    return { state: advance(base, result), feedback: 'correct' };
  }

  if (attempts >= cfg.MAX_ATTEMPTS) {
    // UC-15. Only count support already shown before this attempt. The cap
    // can also be reached with unclear recordings and no hints at all.
    const supported = state.hintLevel > 0 && state.hintLevel === cfg.MAX_HINT_LEVEL;
    const outcome = supported ? 'completed_with_support' : 'inconclusive';
    return {
      state: advance(base, { promptId, outcome, stars: 0, attempts }),
      feedback: 'moving_on',
    };
  }
  if (needsRetry(status)) return retryAfterMiss(base, cfg);
  return { state: base, feedback: 'unclear' };
}

// hintLevel describes the help available BEFORE the answer (scoring and sync).
// Keep the new hint separately, even if the family exits before trying again.
export function applyResult(state, result, at, config = {}) {
  if (state.finished || result.error) return { state, feedback: null };
  const { status, judgedBy } = result;
  const score = attemptScore(result);
  const { state: next, feedback } = decideTurn(state, { status, score, judgedBy }, { ...GAME, ...config });
  const attempt = { promptId: currentPromptId(state), status, score, hintLevel: state.hintLevel, at };
  if (judgedBy) attempt.judgedBy = judgedBy;
  if (feedback === 'hint') attempt.shownHintLevel = next.hintLevel;
  if (feedback === 'moving_on') attempt.outcome = next.results[next.results.length - 1].outcome;
  return { state: { ...next, attemptLog: [...state.attemptLog, attempt] }, feedback };
}

export function summarize(state) {
  return {
    stars: state.results.reduce((sum, r) => sum + r.stars, 0),
    correct: state.results.filter((r) => r.outcome === 'correct' || r.outcome === 'correct_with_hint').length,
    practiced: state.results.length,
    inconclusive: state.results.filter((r) => r.outcome === 'inconclusive').length,
  };
}
