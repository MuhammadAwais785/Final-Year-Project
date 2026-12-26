import AsyncStorage from '@react-native-async-storage/async-storage';
import { loadLastCompleted } from './baselineStore';
import { speechLanguage } from './speechChecklist';
import { hasSetupGoals, validateGoals } from './goals';
import { createDraft, sameGoals } from './goalPlan';

/** Goals on the phone, per child (FR-3). */
const key = (childId) => `@silent_screen/goals/${childId}`;

/** Saved goals, or null when none are saved or the record is unreadable. */
export async function getGoals(childId, { strict = false } = {}) {
  if (!childId) return null;
  const raw = await AsyncStorage.getItem(key(childId));
  if (!raw) return null;
  try {
    const goals = JSON.parse(raw);
    if (!validateGoals(goals).valid) throw new Error('Invalid saved goals');
    return goals;
  } catch (error) {
    if (strict) throw error;
    return null;
  }
}

export async function goalBaseline(childId, language) {
  const latest = await loadLastCompleted(childId);
  const measuredLanguage = speechLanguage(latest);
  return language && measuredLanguage && measuredLanguage !== language ? null : latest;
}

/** A failed optional screening lookup should not hide an existing plan. */
export async function loadGoalPlan(childId, age, language, history) {
  const saved = await getGoals(childId, { strict: true });
  const baseline = await goalBaseline(childId, language).catch((error) => {
    if (!saved) throw error;
    return null;
  });
  let intro = 'plan';
  if (saved && !hasSetupGoals(saved)) intro = 'restored';
  if (!saved && baseline) intro = 'suggested';
  return { ...createDraft(saved, baseline, age, history), intro };
}

// Serialize local edits with restoration so a late response cannot overwrite a parent's changes.
const writes = new Map();
export async function saveGoals(childId, goals, { expected } = {}) {
  if (!childId) throw new Error('A child is required to save goals.');
  const { valid, errors } = validateGoals(goals);
  if (!valid) throw Object.assign(new Error('Goals are not valid.'), { errors });
  const saving = (writes.get(childId) || Promise.resolve()).catch(() => {}).then(async () => {
    if (expected !== undefined && !sameGoals(expected, await getGoals(childId, { strict: true }))) {
      throw Object.assign(new Error('Saved goals changed'), { code: 'stale' });
    }
    await AsyncStorage.setItem(key(childId), JSON.stringify(goals));
    return goals;
  });
  writes.set(childId, saving);
  try {
    return await saving;
  } finally {
    if (writes.get(childId) === saving) writes.delete(childId);
  }
}
