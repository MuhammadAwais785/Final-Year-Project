import { createProgressTracker } from '../../../../backend/src/shared/goalProgress';
import { skillLimit, validatePlan } from '../../../../backend/src/shared/goalPolicy';
import { colourIds } from '../../../../backend/src/shared/colourCatalog';
import { SOUND_IMITATION } from '../m03_games/soundContent';
import { namingBySkill } from '../../../../backend/src/shared/namingCatalog';

export { DAY_MS, PLAN, types as GOAL_TYPES, hasSetupGoals, activityOf, deadline, planEndDate } from '../../../../backend/src/shared/goalPolicy';

export { pictureArea } from '../../../../backend/src/shared/namingCatalog';

export const goalCatalog = {
  ...namingBySkill,
  colours: colourIds,
  sounds: SOUND_IMITATION.items.map((item) => item.id),
};

export const validateGoals = (goals) => validatePlan(goals, goalCatalog);
export const targetLimit = (skill) => skillLimit(goalCatalog, skill);
export const { evaluate: evaluateGoalsProgress, compact: compactRounds, badges: goalBadges } = createProgressTracker(goalCatalog);
