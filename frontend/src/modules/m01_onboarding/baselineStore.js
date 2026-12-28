import AsyncStorage from '../../storage/protectedStorage';
import { canStartNewBaseline } from './baseline';

const inProgressKey = (childId) => `@silent_screen/baseline/${childId}/in_progress`;
const completedKey = (childId) => `@silent_screen/baseline/${childId}/completed`;
const writes = new Map();
const listeners = new Set();

async function read(key) {
  const raw = await AsyncStorage.getItem(key);
  return raw ? JSON.parse(raw) : null;
}

// A restore and a local completion can finish together. Serialize changes for the same child.
function update(childId, operation) {
  if (!childId) return Promise.reject(new Error('A child is required'));
  const previous = writes.get(childId) || Promise.resolve();
  const pending = previous.then(operation, operation);
  writes.set(childId, pending);
  return pending.finally(() => {
    if (writes.get(childId) === pending) writes.delete(childId);
  });
}

export function subscribeToHistory(childId, onChange) {
  const listener = (id, history) => { if (id === childId) onChange(history); };
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function loadInProgress(childId) {
  if (!childId) return null;
  const open = await read(inProgressKey(childId));
  if (open && open.childId !== childId) throw new Error('Baseline child mismatch');
  return open;
}

function ordered(childId, records) {
  const unique = new Map();
  for (const record of records) {
    if (!record || record.childId !== childId || (record.status && record.status !== 'complete') ||
      !Number.isFinite(new Date(record.completedAt).getTime()) || record.completedAt == null) {
      throw new Error('Invalid completed screening');
    }
    const key = record.baselineId || record.completedAt;
    if (!unique.has(key)) unique.set(key, record);
  }
  return [...unique.values()].sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));
}

// Older installations stored one object. The first write folds it into the newest-first list.
export async function loadCompletedHistory(childId) {
  if (!childId) return [];
  const data = await read(completedKey(childId));
  if (!data) return [];
  return ordered(childId, Array.isArray(data) ? data : [data]);
}

export async function loadLastCompleted(childId) {
  return (await loadCompletedHistory(childId))[0] || null;
}

async function mergeHistory(childId, additions, fromCloud = false) {
  const existing = await loadCompletedHistory(childId);
  const history = ordered(childId, fromCloud ? [...additions, ...existing] : [...existing, ...additions]);
  if (history.length !== existing.length || (fromCloud && JSON.stringify(history) !== JSON.stringify(existing))) {
    await AsyncStorage.setItem(completedKey(childId), JSON.stringify(history));
    for (const notify of listeners) notify(childId, history);
  }
  return history;
}

// Restoring older results must not erase a screening that the parent has resumed.
export function restoreCompletedHistory(childId, records) {
  return update(childId, async () => {
    const history = await mergeHistory(childId, records, true);
    const open = await loadInProgress(childId);
    if (open && history.some((row) => row.baselineId === open.baselineId)) {
      await AsyncStorage.removeItem(inProgressKey(childId));
    }
    return history;
  });
}

// Check again inside the write queue: local answers can arrive while the server is responding.
export function restoreDraft(childId, draft, expected = null) {
  return update(childId, async () => {
    if (draft.childId !== childId || draft.status !== 'incomplete') return false;
    const latest = await loadLastCompleted(childId);
    const current = await loadInProgress(childId);
    if (JSON.stringify(current) !== JSON.stringify(expected)) return false;
    if (current && (draft.baselineId !== current.baselineId || draft.responses.length < current.responses.length ||
        (draft.responses.length === current.responses.length && draft.attempts < current.attempts))) return false;
    if (latest?.baselineId === draft.baselineId ||
      !canStartNewBaseline(latest, Date.parse(draft.startedAt))) return false;
    await AsyncStorage.setItem(inProgressKey(childId), JSON.stringify(draft));
    return true;
  });
}

export function saveBaseline(baseline) {
  const { childId } = baseline;
  return update(childId, async () => {
    if (baseline.status !== 'complete') {
      await AsyncStorage.setItem(inProgressKey(childId), JSON.stringify(baseline));
      return;
    }
    const open = await loadInProgress(childId);
    const history = await mergeHistory(childId, [baseline]);
    if (open && open.baselineId === baseline.baselineId) {
      // The result is already durable. Readers and the uploader ignore drafts with a completed ID.
      await AsyncStorage.removeItem(inProgressKey(childId)).catch(() => {});
    }
    return history;
  });
}
