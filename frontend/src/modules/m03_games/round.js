// Pure game-round logic shared by all speech games (UC-5). No React, no storage.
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
  const add = reviewIds.filter((id) => !state.promptIds.includes(id));
  if (state.finished || add.length === 0) return state;
  const promptIds = [...state.promptIds];
  let changed = false;
  for (let i = promptIds.length - 1; i > state.index && add.length > 0; i--) { promptIds[i] = add.shift(); changed = true; }
  return changed ? { ...state, promptIds } : state;
}

export function createRound(promptIds) {
  return {
    promptIds: [...promptIds],
    index: 0,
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

// status: 'recognized' | 'incorrect' | 'inconclusive' | 'no_response' (M04 contract). judgedBy: 'parent' when a grown-up
// counted the answer in helper mode; it is kept with the attempt.
// Every attempt, including inconclusive ones, counts toward the attempt cap so a round always ends.
export function applyResult(state, { status, score, judgedBy }, at, config = {}) {
  if (state.finished) {
    return { state, feedback: null };
  }
  const cfg = { ...GAME, ...config };
  const promptId = currentPromptId(state);
  const attempts = state.attempts + 1;
  const attemptLog = [...state.attemptLog, { promptId, status, score, hintLevel: state.hintLevel, at, ...(judgedBy ? { judgedBy } : {}) }];
  const base = { ...state, attempts, attemptLog };

  if (status === 'recognized') {
    const hinted = state.hintLevel > 0;
    const result = {
      promptId,
      outcome: hinted ? 'correct_with_hint' : 'correct',
      stars: hinted ? cfg.STARS_WITH_HINT : cfg.STARS_CORRECT,
      attempts,
    };
    return { state: advance(base, result), feedback: 'correct' };
  }

  let next = base;
  let feedback = 'unclear'; // BR-22: inconclusive is never a failure
  if (status === 'incorrect' || status === 'no_response') {
    const consecutiveFails = state.consecutiveFails + 1;
    const hintLevel =
      consecutiveFails >= cfg.HINT_AFTER_FAILS
        ? Math.min(consecutiveFails - cfg.HINT_AFTER_FAILS + 1, cfg.MAX_HINT_LEVEL)
        : 0;
    next = { ...base, consecutiveFails, hintLevel };
    feedback = hintLevel > 0 ? 'hint' : 'try_again';
  }

  if (attempts >= cfg.MAX_ATTEMPTS) {
    return {
      state: advance(next, { promptId, outcome: 'inconclusive', stars: 0, attempts }),
      feedback: 'moving_on',
    };
  }
  return { state: next, feedback };
}

export function summarize(state) {
  return {
    stars: state.results.reduce((sum, r) => sum + r.stars, 0),
    correct: state.results.filter((r) => r.outcome !== 'inconclusive').length,
    practiced: state.results.length,
    inconclusive: state.results.filter((r) => r.outcome === 'inconclusive').length,
  };
}
