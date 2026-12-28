import AsyncStorage from '../../storage/protectedStorage';
import { loadLastCompleted } from './baselineStore';
import { speechLanguage } from './speechChecklist';
import { hasSetupGoals, validateGoals } from './goals';
import { createDraft, sameGoals } from './goalPlan';
import createKeyedQueue from '../../utils/createKeyedQueue';

/** Goals on the phone, per child (FR-3). */
const key = (childId) => `@silent_screen/goals/${childId}`;
const archiveKey = (childId) => `@silent_screen/past_goals/${childId}`;
const archiveWrite = createKeyedQueue();

export async function pastGoals(childId) {
  const raw = await AsyncStorage.getItem(archiveKey(childId));
  return raw ? JSON.parse(raw) : [];
}

// One record per plan, even when a phone receives the same history twice.
export function rememberGoals(childId, records, current = () => true) {
  if (!records?.length) return Promise.resolve();
  return archiveWrite(childId, async () => {
    const previous = await pastGoals(childId);
    const unique = new Map();
    for (const goal of [...previous, ...records]) {
      if (!goal?.plan?.closedAt) continue;
      const id = JSON.stringify([goal.id, goal.plan.start]);
      // A later sync must never count practice after the phone closed this plan.
      if (!unique.has(id) || unique.get(id).plan.closedAt > goal.plan.closedAt) unique.set(id, goal);
    }
    const value = JSON.stringify([...unique.values()]);
    if (current() && value !== JSON.stringify(previous)) await AsyncStorage.setItem(archiveKey(childId), value);
  });
}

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
    const previous = await getGoals(childId, { strict: true });
    if (expected !== undefined && !sameGoals(expected, previous)) {
      throw Object.assign(new Error('Saved goals changed'), { code: 'stale' });
    }
    const retired = (previous || []).filter((prior) => prior.plan &&
      !goals.some((next) => next.id === prior.id && next.plan?.start === prior.plan.start));
    await rememberGoals(childId, retired.map((goal) => ({ ...goal, plan: {
      ...goal.plan, closedAt: goal.plan.closedAt ?? Math.max(goal.plan.start, Date.now()),
    } })));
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
