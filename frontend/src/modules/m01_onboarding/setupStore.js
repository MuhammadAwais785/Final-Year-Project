import AsyncStorage from '@react-native-async-storage/async-storage';
import { loadInProgress, loadLastCompleted } from './baselineStore';
import { loadConsent } from './consentStore';
import { hasSetupGoals } from './goals';
import { getGoals } from './goalsStore';

// Only profiles created through the guide have a marker. Existing players keep their current access.
// Use the server's unique child id, just like consent and baseline. Never persist a PIN or form values.
const key = (id) => {
  if (!id) throw new Error('A child is required for setup');
  return `@silent_screen/setup/${id}`;
};

const PENDING = 'pending';
const SKIPPED = 'skipped';
const DONE = 'complete';
const DONE_SKIPPED = 'complete-skipped';

export const beginSetup = (id) => AsyncStorage.setItem(key(id), PENDING);
export const skipScreening = (id) => AsyncStorage.setItem(key(id), SKIPPED);

async function readMarker(id) {
  const value = await AsyncStorage.getItem(key(id));
  // A damaged marker must not unlock games or strand a family on a permanent retry screen.
  if (value === null || [PENDING, SKIPPED, DONE, DONE_SKIPPED].includes(value)) return value;
  return PENDING;
}

export async function needsSetup(id) {
  const value = await readMarker(id);
  return value === PENDING || value === SKIPPED;
}

// Derive the next task from durable records. A process restart cannot undo saved answers.
export async function readSetup(id) {
  const [marker, consent] = await Promise.all([readMarker(id), loadConsent(id)]);
  if (!consent?.audioLocalAllowed) return { step: 'permissions' };
  const baseline = await loadLastCompleted(id);
  if (baseline || marker === SKIPPED) return { step: 'goals', skipped: !baseline };
  const draft = await loadInProgress(id);
  return { step: 'screening', resume: !!draft };
}

export async function finishSetup(id) {
  const [progress, goals] = await Promise.all([readSetup(id), getGoals(id, { strict: true })]);
  if (progress.step !== 'goals' || !hasSetupGoals(goals || [])) return progress;
  await AsyncStorage.setItem(key(id), progress.skipped ? DONE_SKIPPED : DONE);
  return { step: 'complete' };
}
