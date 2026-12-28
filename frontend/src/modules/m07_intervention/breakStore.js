import AsyncStorage from '@react-native-async-storage/async-storage';
import { SESSIONS } from '../../utils/constants';
import createKeyedQueue from '../../utils/createKeyedQueue';
import { soundById } from './calmSounds';
import { RECOVERY, OUTCOMES, isEpisode } from '../../../../backend/src/shared/interventionPolicy';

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
  'breathing',
  'media',
  'sound',
  'recovery',
  'sessionClientId',
]);

async function read(childId) {
  const raw = await AsyncStorage.getItem(breakKey(childId));
  if (!raw) return [];
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error('Invalid break history');
  return parsed.filter((row) => row?.childId === childId && row.clientId);
}

function trim(list, keepId) {
  let extra = list.length - SESSIONS.MAX_PER_CHILD;
  if (extra <= 0) return list;
  return list.filter((item) => {
    const pendingAlert = isEpisode(item) && !item.acknowledgedAt;
    if (extra > 0 && (!keepId || item.id !== keepId) && !pendingAlert && (item.synced || item.localOnly)) {
      extra -= 1;
      return false;
    }
    return true;
  });
}

const enqueue = createKeyedQueue();

export const removeBreakHistory = (childId) => enqueue(childId, () => AsyncStorage.removeItem(breakKey(childId)));

/**
 * Persists a calming break event offline for later sync (BR-20, BR-25).
 */
export function saveBreakEvent(childId, event, { localOnly = false } = {}) {
  if (!childId || !event) return Promise.resolve(null);
  for (const key of Object.keys(event)) {
    if (!ALLOWED_KEYS.has(key)) {
      return Promise.reject(new Error(`Disallowed field '${key}' in break event (BR-25)`));
    }
  }
  for (const field of ['breathing', 'media']) {
    if (event[field] !== undefined && !OUTCOMES.includes(event[field])) {
      return Promise.reject(new Error('Invalid break outcome'));
    }
  }
  if (event.recovery != null && (!RECOVERY.includes(event.recovery) || event.triggerType !== 'sustained_stress')) {
    return Promise.reject(new Error('Invalid recovery evidence'));
  }
  if (event.sound !== undefined && !soundById(event.sound)) {
    return Promise.reject(new Error('Invalid break sound'));
  }
  // A voluntary rest must never generate a parent stress alert.
  const privateEvent = localOnly || event.triggerType === 'manual';
  const entry = { ...event, childId, synced: false };
  if (privateEvent) {
    entry.localOnly = true;
    delete entry.avgStress;
    delete entry.peakStress;
  }
  return enqueue(childId, async () => {
    const current = await read(childId);
    const existing = current.find((row) => row.clientId === entry.clientId);
    if (existing) return existing;
    const next = trim([...current, entry]);
    await AsyncStorage.setItem(breakKey(childId), JSON.stringify(next));
    return entry;
  });
}

export async function getBreakEvents(childId) {
  if (!childId) return [];
  return enqueue(childId, async () => (await read(childId)).sort((a, b) => b.startedAt - a.startedAt));
}

export async function getUnsyncedBreakEvents(childId) {
  if (!childId) return [];
  return enqueue(childId, async () => (await read(childId))
    .filter((item) => !item.synced && !item.localOnly && item.triggerType !== 'manual')
    .map((item) => item.uploaded && item.acknowledgedAt
      ? { clientId: item.clientId, childId, acknowledgedAt: item.acknowledgedAt, dismissalOnly: true }
      : item));
}

export function markBreaksSynced(childId, clientIds, sentDismissals = []) {
  if (!childId) return Promise.reject(new Error('childId required'));
  const ids = new Set(clientIds ?? []);
  return enqueue(childId, async () => {
    const current = await read(childId);
    const updated = current.map((item) => {
      if (!ids.has(item.clientId)) return item;
      const pendingDismissal = item.acknowledgedAt && !sentDismissals.includes(item.clientId);
      return { ...item, uploaded: true, synced: !pendingDismissal };
    });
    await AsyncStorage.setItem(breakKey(childId), JSON.stringify(updated));
  });
}

export function acknowledgeEpisodes(childId, clientIds) {
  const seen = new Set(clientIds);
  return enqueue(childId, async () => {
    const rows = await read(childId);
    const updated = rows.map((row) => {
      if (!seen.has(row.clientId) || !isEpisode(row) || row.acknowledgedAt) return row;
      return { ...row, acknowledgedAt: Date.now(), uploaded: !!(row.synced || row.uploaded), synced: false };
    });
    await AsyncStorage.setItem(breakKey(childId), JSON.stringify(updated));
  });
}

// Preserve a local dismissal if an older online response arrives later.
export function cacheBreakHistory(childId, records, isCurrent, keepId) {
  return enqueue(childId, async () => {
    const current = await read(childId);
    if (!isCurrent()) return;
    const rows = new Map(current.map((item) => [item.clientId, item]));
    for (const row of records) {
      if (row?.childId !== childId || !row.clientId || !Number.isFinite(row.startedAt)) continue;
      const local = rows.get(row.clientId);
      if (local?.localOnly) continue;
      const safe = Object.fromEntries([...ALLOWED_KEYS].filter((key) => row[key] != null).map((key) => [key, row[key]]));
      rows.set(row.clientId, {
        ...safe, id: row.id, alertState: row.alertState, alertSentAt: row.alertSentAt, alertGroup: row.alertGroup,
        acknowledgedAt: row.acknowledgedAt || local?.acknowledgedAt || null,
        uploaded: true, synced: !local?.acknowledgedAt || !!row.acknowledgedAt,
      });
    }
    const next = trim([...rows.values()].sort((a, b) => a.startedAt - b.startedAt), keepId);
    const serialized = JSON.stringify(next);
    if (isCurrent() && serialized !== JSON.stringify(current)) await AsyncStorage.setItem(breakKey(childId), serialized);
  });
}
