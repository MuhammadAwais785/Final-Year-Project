import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  attentionMode, attentionPayload, maySyncAttention, validAttention, HISTORY_MS,
} from '../../../../backend/src/shared/attentionPolicy';
import { loadConsent } from '../m01_onboarding/consentStore';
import { createClientId } from '../../utils/helpers';

const key = (childId) => '@silent_screen/attention/' + childId;
let writes = Promise.resolve();

async function read(childId) {
  const raw = await AsyncStorage.getItem(key(childId));
  const rows = raw ? JSON.parse(raw) : [];
  if (!Array.isArray(rows)) throw new Error('Invalid attention history');
  const cutoff = Date.now() - HISTORY_MS;
  return rows.filter((row) => validAttention(row) && row.childId === childId &&
    (row.pending === true || row.at >= cutoff));
}

function enqueue(operation) {
  const task = writes.then(operation);
  writes = task.catch(() => {});
  return task;
}

function update(childId, change) {
  return enqueue(async () => {
    const next = await change(await read(childId));
    if (!next) return false;
    await AsyncStorage.setItem(key(childId), JSON.stringify(next));
    return true;
  });
}

export async function getAttentionHistory(childId) {
  await writes;
  return read(childId);
}

export async function pendingAttention(childId) {
  if (attentionMode(await loadConsent(childId)) !== 'sync') return [];
  const rows = await getAttentionHistory(childId);
  if (!rows.some((row) => row.pending === true)) return [];
  // Permission may have changed while waiting for a write or a slow read.
  const current = await loadConsent(childId);
  return rows.filter((row) => row.pending === true && maySyncAttention(current, row.consentVersion));
}

export function saveAttention(childId, summary, consent) {
  const mode = attentionMode(consent);
  if (mode === 'off' || consent.childId !== childId) return Promise.resolve(false);
  const row = attentionPayload({ ...summary, childId, clientId: createClientId(), consentVersion: consent.version });
  if (!validAttention(row)) return Promise.resolve(false);
  return update(childId, async (rows) => {
    const current = await loadConsent(childId);
    if (attentionMode(current) !== mode || current.version !== consent.version) return null;
    const retained = rows.map((item) => item.pending && item.consentVersion !== current.version
      ? { ...item, pending: false } : item);
    return [...retained, { ...row, pending: mode === 'sync' }];
  });
}

export function markAttentionSynced(childId, ids) {
  const accepted = new Set(ids);
  return update(childId, (rows) => {
    // A profile can be removed while the request is in flight.
    if (!rows.some((row) => row.pending && accepted.has(row.clientId))) return null;
    return rows.map((row) => accepted.has(row.clientId) ? { ...row, pending: false } : row);
  });
}

export function removeAttentionHistory(childId) {
  return enqueue(() => AsyncStorage.removeItem(key(childId)));
}
