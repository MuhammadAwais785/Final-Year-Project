import AsyncStorage from '@react-native-async-storage/async-storage';
import { loadLastCompleted } from './baselineStore';
import { speechLanguage } from './speechChecklist';
import { GOAL_TYPES, editableGoals, hasSetupGoals, suggestedAreas, validateGoals } from './goals';

/** Goals on the phone, per child (FR-3). */
const key = (childId) => `@silent_screen/goals/${childId}`;

/** Saved goals, or null when none are saved or the record is unreadable. */
export async function getGoals(childId, { strict = false } = {}) {
  if (!childId) return null;
  const raw = await AsyncStorage.getItem(key(childId));
  if (!raw) return null;
  try {
    const goals = JSON.parse(raw);
    const valid = Array.isArray(goals)
      ? goals.filter((g) => g?.id && Object.values(GOAL_TYPES).includes(g.type))
      : null;
    // A damaged list must never look like an intentional deletion to the uploader.
    if (strict && (!valid || valid.length !== goals.length || !validateGoals(valid).valid)) {
      throw new Error('Invalid saved goals');
    }
    return valid;
  } catch (error) {
    if (strict) throw error;
    return null;
  }
}

/** A failed optional screening lookup should not hide an existing plan. */
export async function loadGoalPlan(childId, age, language) {
  const saved = await getGoals(childId, { strict: true });
  const latest = await loadLastCompleted(childId).catch((error) => {
    if (!saved) throw error;
    return null;
  });
  const measuredLanguage = speechLanguage(latest);
  const baseline = language && measuredLanguage && measuredLanguage !== language ? null : latest;
  const suggestions = suggestedAreas(baseline);
  let intro = 'plan';
  if (saved && !hasSetupGoals(saved)) intro = 'restored';
  if (!saved && baseline) intro = 'suggested';
  return { goals: editableGoals(saved, baseline, age), suggestions, intro };
}

/** Validates, then saves. Throws (with .errors for invalid goals) so bad data never reaches storage (BR-7). */
export async function saveGoals(childId, goals) {
  if (!childId) throw new Error('A child is required to save goals.');
  const { valid, errors } = validateGoals(goals);
  if (!valid) throw Object.assign(new Error('Goals are not valid.'), { errors });
  await AsyncStorage.setItem(key(childId), JSON.stringify(goals));
  return goals;
}
