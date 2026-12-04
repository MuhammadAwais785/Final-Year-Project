import AsyncStorage from '@react-native-async-storage/async-storage';
import { SESSIONS } from '../../utils/constants';

/**
 * Privacy-preserving M-07 calming break events stored offline per child (BR-24, BR-25).
 * Never stores camera frames, images, or audio. Synced via M-08 /api/sync.
 */
const breakKey = (childId) => `@silent_screen/breaks/${childId}`;

const ALLOWED_KEYS = new Set([
  'clientId',
  'childId',
  'activity',
  'triggerType',
  'avgStress',
  'peakStress',
  'startedAt',
  'endedAt',
  'completed',
]);

async function read(childId) {
  const raw = await AsyncStorage.getItem(breakKey(childId));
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
 * Persists a calming break event offline for later sync (BR-20, BR-25).
 */
export function saveBreakEvent(childId, event) {
  if (!childId || !event) return Promise.resolve(null);
  for (const key of Object.keys(event)) {
    if (!ALLOWED_KEYS.has(key)) {
      return Promise.reject(new Error(`Disallowed field '${key}' in break event (BR-25)`));
    }
  }
  const entry = { ...event, childId, synced: false };
  return enqueue(childId, async () => {
    const current = await read(childId);
    const next = trim([...current, entry]);
    await AsyncStorage.setItem(breakKey(childId), JSON.stringify(next));
    return entry;
  });
}

export async function getBreakEvents(childId) {
  if (!childId) return [];
  return [...(await read(childId))].reverse();
}

export async function getUnsyncedBreakEvents(childId) {
  if (!childId) return [];
  return (await read(childId)).filter((item) => !item.synced);
}

export function markBreaksSynced(childId, clientIds) {
  if (!childId) return Promise.reject(new Error('childId required'));
  const ids = new Set(clientIds ?? []);
  return enqueue(childId, async () => {
    const current = await read(childId);
    const updated = current.map((item) => (ids.has(item.clientId) ? { ...item, synced: true } : item));
    await AsyncStorage.setItem(breakKey(childId), JSON.stringify(updated));
  });
}
