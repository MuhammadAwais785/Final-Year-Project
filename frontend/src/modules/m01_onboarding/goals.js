import { GOALS } from '../../utils/constants';
import { createClientId } from '../../utils/helpers';
import { NAMING_AREAS } from './baselineChecklist';
import { summariseBaseline } from './baselineAnalysis';

/**
 * Goals rules (FR-3, BR-7) as pure functions. A goal is { id, type, target?, skill? }:
 *   weekly_words  -> target = words per week
 *   daily_minutes -> target = minutes per day
 *   skill         -> skill = one id from SKILLS
 */
export const GOAL_TYPES = { WEEKLY_WORDS: 'weekly_words', DAILY_MINUTES: 'daily_minutes', SKILL: 'skill' };

export const SKILLS = [...NAMING_AREAS, 'colours', 'sounds'];
export const MAX_SKILLS = GOALS.MAX - 2; // Reserve both weekly words and daily practice time (BR-7).

// BR-7: setup needs all three targets. Keep reading older, smaller goal lists.
export function hasSetupGoals(goals) {
  return Object.values(GOAL_TYPES).every((type) => goals.some((goal) => goal.type === type));
}

const newGoal = (fields) => ({ id: createClientId(), ...fields });

// Repeat and sound tasks must not inflate the original ten-picture scale.
function pictureCount(summary) {
  const naming = summary?.sections?.find((s) => s.section === 'naming');
  if (!naming) return summary?.named ?? 5;
  return naming.attempted >= 5 ? Math.round(10 * naming.named / naming.attempted) : 5;
}

/** Weekly target by words said: 0-2 -> 5, 3-5 -> 10, 6-8 -> 15, 9+ -> 20 (steps: to confirm with supervisor). */
function weeklyWordsFor(said) {
  const target = said <= 2 ? 5 : said <= 5 ? 10 : said <= 8 ? 15 : 20;
  return Math.min(GOALS.WORDS_MAX, target);
}

/** Daily minutes by age: 3-4 -> 5, 5-6 -> 10, 7 -> 15 (to confirm with supervisor). Unknown age -> 10. */
function dailyMinutesFor(age) {
  const minutes = !Number.isInteger(age) ? 10 : age <= 4 ? 5 : age <= 6 ? 10 : 15;
  return Math.min(GOALS.MINUTES_MAX, Math.max(GOALS.MINUTES_MIN, minutes));
}

/** Use the same non-skipped pictures as the screening breakdown. */
function priorities(summary) {
  const areas = (summary?.areas || []).filter((area) => area.attempted)
    .sort((a, b) => a.named / a.attempted - b.named / b.attempted);
  if (!summary?.sections) return areas.slice(0, 1);
  return areas.filter((area) => area.notYet > 0).slice(0, MAX_SKILLS);
}

export function suggestedAreas(baseline) {
  return priorities(summariseBaseline(baseline));
}

export function weakestSkill(baseline) {
  return suggestedAreas(baseline)[0]?.skill ?? NAMING_AREAS[0];
}

/** Two numeric goals and up to three editable focus areas (BR-7). */
export function suggestGoals(baselineResult, childAge) {
  const summary = summariseBaseline(baselineResult);
  const focus = priorities(summary).map((area) => area.skill);
  if (!focus.length) focus.push(NAMING_AREAS[0]);
  return [
    newGoal({ type: GOAL_TYPES.WEEKLY_WORDS, target: weeklyWordsFor(pictureCount(summary)) }),
    newGoal({ type: GOAL_TYPES.DAILY_MINUTES, target: dailyMinutesFor(childAge) }),
    ...focus.map((skill) => newGoal({ type: GOAL_TYPES.SKILL, skill })),
  ];
}

const inRange = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;

/**
 * Checks a goal list. Errors are { index, code } (index null = the whole list); the screen turns codes into text.
 * Codes: too_many (BR-7), bad_type, words_range, minutes_range, bad_skill, duplicate.
 * Weekly words and daily minutes may appear once; a skill may appear once per skill.
 * @returns {{ valid: boolean, errors: Array<{ index: number|null, code: string }> }}
 */
export function validateGoals(goals) {
  const errors = [];
  if (!Array.isArray(goals)) return { valid: false, errors: [{ index: null, code: 'bad_type' }] };
  if (goals.length > GOALS.MAX) errors.push({ index: null, code: 'too_many' });
  const seen = new Set();
  goals.forEach((goal, index) => {
    const { type } = goal || {};
    if (type === GOAL_TYPES.WEEKLY_WORDS && !inRange(goal.target, GOALS.WORDS_MIN, GOALS.WORDS_MAX)) errors.push({ index, code: 'words_range' });
    else if (type === GOAL_TYPES.DAILY_MINUTES && !inRange(goal.target, GOALS.MINUTES_MIN, GOALS.MINUTES_MAX)) errors.push({ index, code: 'minutes_range' });
    else if (type === GOAL_TYPES.SKILL && !SKILLS.includes(goal.skill)) errors.push({ index, code: 'bad_skill' });
    else if (!Object.values(GOAL_TYPES).includes(type)) { errors.push({ index, code: 'bad_type' }); return; }
    const key = type === GOAL_TYPES.SKILL ? `skill:${goal.skill}` : type;
    if (seen.has(key)) errors.push({ index, code: 'duplicate' });
    seen.add(key);
  });
  return { valid: errors.length === 0, errors };
}

// Older profiles can have missing targets. Offer defaults in the editor only,
// preserving every saved goal and its sync ID until the parent confirms the plan.
export function editableGoals(saved, baseline, age) {
  if (!saved) return suggestGoals(baseline, age);
  const missing = hasSetupGoals(saved) ? [] : suggestGoals(baseline, age)
    .filter((suggestion) => !saved.some((goal) => goal.type === suggestion.type));
  return [...saved, ...missing];
}

export function toggleSkill(goals, skill) {
  if (!SKILLS.includes(skill)) return goals;
  const selected = goals.find((goal) => goal.type === GOAL_TYPES.SKILL && goal.skill === skill);
  if (selected) return goals.filter((goal) => goal !== selected);
  if (goals.length >= GOALS.MAX) return goals;
  return [...goals, newGoal({ type: GOAL_TYPES.SKILL, skill })];
}

export function practiceSplit(minutes) {
  if (!inRange(minutes, GOALS.MINUTES_MIN, GOALS.MINUTES_MAX)) return null;
  const first = Math.floor(minutes / 2);
  return [first, minutes - first];
}
