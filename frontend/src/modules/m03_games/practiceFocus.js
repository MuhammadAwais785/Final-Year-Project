import { isSoundFocus } from '../../../../backend/src/shared/soundSessions';
import { soundItem } from './soundContent';
import { ACTIVITIES } from '../../utils/constants';
import { NAMING_AREAS } from '../m01_onboarding/baselineChecklist';
import { GOAL_TYPES, SKILLS } from '../m01_onboarding/goals';
import { activityOf, evaluateGoalsProgress, goalCatalog, pictureArea } from '../m01_onboarding/goalRules';

const colourIds = new Set(goalCatalog.colours);
const soundIds = new Set(goalCatalog.sounds);

export function practiceFocus(goals, history = {}) {
  const focus = {};
  const items = evaluateGoalsProgress({ ...history, goals: goals || [] });
  for (const { goal, status } of items) {
    if (status && status !== 'active') continue;
    if (goal.type !== GOAL_TYPES.SKILL || !SKILLS.includes(goal.skill)) continue;
    const game = activityOf(goal.skill);
    if (!focus[game]) focus[game] = [];
    focus[game].push(goal.skill);
  }
  return focus;
}

// Give each activity one review round after a screening. An interrupted
// round never consumes the review for this activity or for another one.
export function screeningReview(map, sessions, attempts = []) {
  if (!map) return {};
  // An animal or nature round never consumes the baseline phoneme practice.
  const nature = new Set(attempts.filter((a) => soundItem(a?.promptId)?.mode === 'nature')
    .map((a) => a.sessionClientId));
  const completed = new Set(sessions.filter((s) => !s.partial && s.practiced > 0 &&
    !isSoundFocus(s) && !nature.has(s.clientId) && s.endedAt >= map.date.getTime()).map((s) => s.activity));
  const review = {};
  if (!completed.has(ACTIVITIES.OBJECT_NAMING)) review[ACTIVITIES.OBJECT_NAMING] = map.practiceWords;
  if (!completed.has(ACTIVITIES.SOUND_IMITATION)) review[ACTIVITIES.SOUND_IMITATION] = map.practiceSounds;
  return review;
}

// After shuffling, take turns across the selected topics. Keep two of the
// usual six slots for variety. Never introduce a prompt outside the given pool.
export function prioritisePictures(shuffled, skills, size) {
  const groups = NAMING_AREAS.filter((area) => skills.includes(area))
    .map((area) => shuffled.filter((id) => pictureArea[id] === area));
  if (!groups.length) return shuffled;
  const focus = [];
  const limit = Math.ceil(size * 2 / 3);
  for (let i = 0; focus.length < limit && groups.some((group) => group.length > i); i++) {
    for (const group of groups) {
      if (group[i] && focus.length < limit) focus.push(group[i]);
    }
  }
  const remaining = shuffled.filter((id) => !focus.includes(id));
  const extra = remaining.filter((id) => !skills.includes(pictureArea[id]));
  return [...focus, ...extra, ...remaining.filter((id) => skills.includes(pictureArea[id]))];
}

export function namedBySkill(sessions, attempts) {
  const games = new Map(sessions.filter((s) => s.clientId).map((s) => [s.clientId, s.activity]));
  const named = new Map(SKILLS.map((skill) => [skill, new Set()]));
  for (const attempt of attempts) {
    if (attempt?.status !== 'recognized' || !attempt.promptId) continue;
    const game = games.get(attempt.sessionClientId);
    if (game === ACTIVITIES.SOUND_IMITATION && soundIds.has(attempt.promptId)) named.get('sounds').add(attempt.promptId);
    if (game === ACTIVITIES.COLOUR_MATCHING && colourIds.has(attempt.promptId)) named.get('colours').add(attempt.promptId);
    if (game === ACTIVITIES.OBJECT_NAMING) named.get(pictureArea[attempt.promptId])?.add(attempt.promptId);
  }
  return named;
}
