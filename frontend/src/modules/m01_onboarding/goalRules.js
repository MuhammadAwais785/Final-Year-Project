import { createProgressTracker } from '../../../../backend/src/shared/goalProgress';
import { skillLimit, validatePlan } from '../../../../backend/src/shared/goalPolicy';
import { colourItemIds } from '../m03_games/colourContent';
import { SOUND_IMITATION } from '../m03_games/soundContent';
import { AREA_OF_TASK, NAMING_AREAS } from './baselineChecklist';

export { DAY_MS, PLAN, types as GOAL_TYPES, hasSetupGoals, activityOf, deadline, planEndDate } from '../../../../backend/src/shared/goalPolicy';

export const pictureArea = {
  ...AREA_OF_TASK, banana: 'naming_food', mango: 'naming_food', egg: 'naming_food',
  duck: 'naming_animals', bird: 'naming_animals', tree: 'naming_objects',
};

export const goalCatalog = {
  ...Object.fromEntries(NAMING_AREAS.map((area) => [area, Object.keys(pictureArea).filter((id) => pictureArea[id] === area)])),
  colours: colourItemIds(),
  sounds: SOUND_IMITATION.items.map((item) => item.id),
};

export const validateGoals = (goals) => validatePlan(goals, goalCatalog);
export const targetLimit = (skill) => skillLimit(goalCatalog, skill);
export const { evaluate: evaluateGoalsProgress, compact: compactRounds } = createProgressTracker(goalCatalog);
