/**
 * M06 — Difficulty: nextDifficulty
 *
 * Decides what level a child should play at next and which higher levels
 * have been unlocked (BR-14, BR-4, FR-14).
 *
 * Rules:
 *   • Start with a supported baseline level, then use completed gameplay history.
 *   • Promote one step after PROMOTE_AFTER_CORRECT correct answers IN A ROW.
 *   • Only promote between rounds, never mid-round (BR-14).
 *   • Demote one step after DEMOTE_AFTER_FAILED failed rounds IN A ROW at the same level (FR-17).
 *   • An unlocked level stays unlocked, also after a step down.
 *
 * Levels are the numbers in LEVELS (constants.js): 1 → 2 → 3
 *
 * Usage:
 *   const { level, unlocked } = nextDifficulty(childId, activity, history);
 *   // level    — the level to play next
 *   // unlocked — array of levels unlocked so far, e.g. [1, 2]
 *
 * @param {string}   childId   - child profile id
 * @param {string}   activity  - game id, one of the ACTIVITIES values (constants.js)
 * @param {object[]} history   - recent round results:
 *                               [{ correct: boolean, level: number }, ...]
 *                               Most-recent entry LAST.
 * @returns {{ level: number, unlocked: number[] }}
 */

import { isSoundFocus } from '../../../../backend/src/shared/soundSessions';
import { ACTIVITIES, DIFFICULTY, LEVELS } from '../../utils/constants';

/** How many correct-in-a-row before we promote, and failed-in-a-row before we step down (from constants). */
const PROMOTE_AFTER = DIFFICULTY.PROMOTE_AFTER_CORRECT; // default 3
const DEMOTE_AFTER = DIFFICULTY.DEMOTE_AFTER_FAILED; // default 2

/**
 * Count trailing consecutive correct answers at the same level.
 * We only look at results from the CURRENT level to avoid double-counting.
 */
function trailing(history, currentLevel, correct) {
  let count = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    const r = history[i];
    if (r.level !== currentLevel || !!r.correct !== correct) break;
    count += 1;
  }
  return count;
}

/**
 * Derive which levels are already unlocked from the history.
 * A level is unlocked if the child has ever played at it.
 */
function derivedUnlocked(history, startLevel) {
  const seen = new Set([startLevel]);
  history.forEach((r) => seen.add(r.level));
  return LEVELS.filter((l) => seen.has(l));
}

// Only imitation uses the baseline to skip level one. Start with syllables if the
// child copied every sound and most of the full screening was scoreable.
export function startingLevel(activity, map) {
  if (activity !== ACTIVITIES.SOUND_IMITATION || !map) return LEVELS[0];
  const sounds = map.sections.find((s) => s.section === 'sound');
  return sounds?.named === 5 && map.attempted >= 15 && map.score >= 80 ? LEVELS[1] : LEVELS[0];
}

export function nextDifficulty(childId, activity, history = [], map = null) {
  const lastEntry = history.length > 0 ? history[history.length - 1] : null;
  const currentLevel = lastEntry?.level ?? startingLevel(activity, map);
  const currentIdx   = LEVELS.indexOf(currentLevel);

  const unlocked = derivedUnlocked(history, currentLevel);
  if (!unlocked.includes(LEVELS[0])) unlocked.unshift(LEVELS[0]);

  // Check for promotion
  const streak = trailing(history, currentLevel, true);
  const canPromote = currentIdx < LEVELS.length - 1;

  if (canPromote && streak >= PROMOTE_AFTER) {
    const nextLevel = LEVELS[currentIdx + 1];
    if (!unlocked.includes(nextLevel)) {
      unlocked.push(nextLevel);
    }
    return { level: nextLevel, unlocked };
  }

  // A step down after repeated failed rounds, so the child is not stuck at a level that is too hard (FR-17, BR-14: between rounds only).
  if (currentIdx > 0 && trailing(history, currentLevel, false) >= DEMOTE_AFTER) {
    return { level: LEVELS[currentIdx - 1], unlocked };
  }

  return { level: currentLevel, unlocked };
}

/**
 * Words to practise again (FR-17): prompts of this activity that the child did not get right in a recent round,
 * and has not got right since. Most recent first, at most `max`. Uses only saved metadata (BR-20).
 * @param {object[]} sessions - newest-first sessions from sessionStore.getSessions(childId)
 * @param {object[]} attempts - sessionStore.getAttempts(childId)
 * @param {string}   activity - ACTIVITIES id
 * @param {string[]} candidates - prompt ids that may be used in the new round (the current level's items)
 */
export function wordsToReview(sessions = [], attempts = [], activity, candidates = [], max = DIFFICULTY.REVIEW_WORDS) {
  const pool = new Set(candidates);
  const recent = (sessions || []).filter((s) => s && s.activity === activity).slice(0, 5); // newest first
  const done = new Set(); // got right in a newer round, or already chosen
  const review = [];
  for (const s of recent) {
    const own = (attempts || []).filter((a) => a && a.sessionClientId === s.clientId && pool.has(a.promptId));
    const right = new Set(own.filter((a) => a.status === 'recognized').map((a) => a.promptId));
    for (const a of own) {
      if (!right.has(a.promptId) && !done.has(a.promptId) && review.length < max) review.push(a.promptId);
      done.add(a.promptId);
    }
    right.forEach((id) => done.add(id));
  }
  return review;
}

/**
 * Convert saved rounds from sessionStore.getSessions() into nextDifficulty() history.
 *
 * Rules:
 *   • getSessions() returns newest first; nextDifficulty() expects oldest first (most-recent LAST),
 *     so the filtered array is reversed without mutating the caller's array.
 *   • Incomplete (`partial === true`) rounds are skipped so a calming break or early exit
 *     never breaks the child's streak.
 *   • Rounds with `practiced <= 0` are skipped to avoid dividing by zero.
 *   • A completed round counts as `correct: true` when `correct / practiced >= DIFFICULTY.ROUND_PASS_RATIO`.
 *
 * @param {object[]} sessions - newest-first sessions from sessionStore.getSessions(childId)
 * @param {string}   [activity] - optional ACTIVITIES id to filter by
 * @returns {{ correct: boolean, level: number }[]}
 */
export function sessionsToHistory(sessions = [], activity = null) {
  if (!Array.isArray(sessions) || sessions.length === 0) return [];

  const history = [];
  // Walk backwards so oldest sessions end up first and the most recent round ends up last.
  for (let i = sessions.length - 1; i >= 0; i--) {
    const s = sessions[i];
    if (!s || s.partial || isSoundFocus(s)) continue;
    if (activity && s.activity !== activity) continue;
    if (!s.practiced || s.practiced <= 0) continue;

    const ratio = (s.correct || 0) / s.practiced;
    const level = LEVELS.includes(s.level) ? s.level : LEVELS[0];
    history.push({
      correct: ratio >= DIFFICULTY.ROUND_PASS_RATIO,
      level,
    });
  }
  return history;
}

/** The dashboard and Child Mode share the same initial and unlocked levels. */
export function summarizeActivityLevels(childId, sessions = [], map) {
  return Object.values(ACTIVITIES).map((activity) => {
    const history = sessionsToHistory(sessions, activity);
    const { level, unlocked } = nextDifficulty(childId, activity, history, map);
    return { activity, level, unlocked };
  });
}
