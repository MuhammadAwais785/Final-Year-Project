import AsyncStorage from '../../storage/protectedStorage';
import { SESSIONS } from '../../utils/constants';
import { total, validMood } from '../../../../backend/src/shared/moodPolicy';

/**
 * Derived numeric stress summaries on the phone, per child (M-05, BR-24, BR-25).
 * Never stores camera frames, images, or audio. Kept for M-08 backend sync.
 */
const stressKey = (childId) => `@silent_screen/stress/${childId}`;

const ALLOWED_KEYS = new Set([
  'clientId',
  'childId',
  'activity',
  'avgStress',
  'peakStress',
  'sampleCount',
  'sessionClientId',
  'mood',
  'consentVersion',
  'at',
]);

async function read(childId) {
  const raw = await AsyncStorage.getItem(stressKey(childId));
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => x && typeof x === 'object' && x.clientId) : [];
  } catch {
    return [];
  }
}

function trim(list) {
  let extra = list.length - SESSIONS.MAX_PER_CHILD;
  if (extra <= 0) return list;
  return list.filter((item) => {
    if (extra > 0 && item.synced) {
      extra -= 1;
      return false;
    }
    return true;
  });
}

const queues = new Map();
function enqueue(childId, task) {
  const run = (queues.get(childId) ?? Promise.resolve()).then(task);
  queues.set(childId, run.catch(() => {}));
  return run;
}

/**
 * Persists a numeric stress summary created by `buildStressSummary()` (BR-25).
 */
export function saveStressSummary(childId, summary) {
  if (!childId || !summary) return Promise.resolve(null);
  if (summary.mood && (!validMood(summary.mood) || total(summary.mood) !== summary.sampleCount ||
      summary.childId !== childId || !summary.sessionClientId || !Number.isInteger(summary.consentVersion))) {
    return Promise.reject(new Error('Invalid expression counts'));
  }
  for (const key of Object.keys(summary)) {
    if (!ALLOWED_KEYS.has(key)) {
      return Promise.reject(new Error(`Disallowed field '${key}' in stress summary (BR-25)`));
    }
  }
  const entry = { ...summary, childId, synced: false };
  return enqueue(childId, async () => {
    const current = await read(childId);
    const next = trim([...current, entry]);
    await AsyncStorage.setItem(stressKey(childId), JSON.stringify(next));
    return entry;
  });
}

export async function getStressSummaries(childId) {
  if (!childId) return [];
  return [...(await read(childId))].reverse();
}

export async function getUnsyncedStressSummaries(childId) {
  if (!childId) return [];
  return (await read(childId)).filter((item) => !item.synced);
}

export function markStressSynced(childId, clientIds) {
  if (!childId) return Promise.reject(new Error('childId required'));
  const ids = new Set(clientIds ?? []);
  return enqueue(childId, async () => {
    const current = await read(childId);
    const updated = current.map((item) => (ids.has(item.clientId) ? { ...item, synced: true } : item));
    await AsyncStorage.setItem(stressKey(childId), JSON.stringify(updated));
  });
}
