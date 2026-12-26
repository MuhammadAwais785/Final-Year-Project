import { ACTIVITIES } from '../../utils/constants';
import { AREA_OF_TASK, NAMING_AREAS } from '../m01_onboarding/baselineChecklist';
import { GOAL_TYPES, SKILLS } from '../m01_onboarding/goals';
import { colourItemIds } from './colourContent';
import { SOUND_IMITATION } from './soundContent';

const colourIds = new Set(colourItemIds());
const soundIds = new Set(SOUND_IMITATION.items.map((item) => item.id));

// The speech game adds six pictures to the screening set. Use one classification
// for choosing pictures and crediting practice on the dashboard.
const pictureArea = {
  ...AREA_OF_TASK, banana: 'naming_food', mango: 'naming_food', egg: 'naming_food',
  duck: 'naming_animals', bird: 'naming_animals', tree: 'naming_objects',
};

export function practiceFocus(goals) {
  const focus = {};
  for (const goal of goals ?? []) {
    if (goal.type !== GOAL_TYPES.SKILL || !SKILLS.includes(goal.skill)) continue;
    const game = goal.skill === 'sounds' ? ACTIVITIES.SOUND_IMITATION :
      goal.skill === 'colours' ? ACTIVITIES.COLOUR_MATCHING : ACTIVITIES.OBJECT_NAMING;
    if (!focus[game]) focus[game] = [];
    focus[game].push(goal.skill);
  }
  return focus;
}

// Give each activity one review round after a screening. An interrupted
// round never consumes the review for this activity or for another one.
export function screeningReview(map, sessions) {
  if (!map) return {};
  const completed = new Set(sessions.filter((s) => !s.partial && s.practiced > 0 &&
    s.endedAt >= map.date.getTime()).map((s) => s.activity));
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
