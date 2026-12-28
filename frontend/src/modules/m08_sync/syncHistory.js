import storage from '../../storage/protectedStorage';
import createKeyedQueue from '../../utils/createKeyedQueue';

const key = (id) => '@silent_screen/sync_log/' + id;
const enqueue = createKeyedQueue();
const listeners = new Set();

export function subscribeProgress(childId, listener) {
  const notify = (changed) => { if (childId === changed) listener(); };
  listeners.add(notify);
  return () => listeners.delete(notify);
}

export async function readSyncHistory(childId) {
  const raw = await storage.getItem(key(childId));
  const saved = raw ? JSON.parse(raw) : {};
  return { lastSuccess: saved.lastSuccess, entries: Array.isArray(saved.entries) ? saved.entries : [] };
}

// Diagnostics contain counts and categories only. Never persist payloads, errors or tokens.
export function recordSync(childId, outcome, current) {
  return enqueue(childId, async () => {
    const previous = await readSyncHistory(childId);
    if (!current()) return;
    const { phase, confirmed, conflicts, reason } = outcome;
    const entry = { at: Date.now(), phase, confirmed, conflicts, reason };
    const entries = [entry, ...previous.entries].slice(0, 12);
    const lastSuccess = phase === 'done' ? entry.at : previous.lastSuccess;
    await storage.setItem(key(childId), JSON.stringify({ lastSuccess, entries }));
    if (current() && phase === 'done') listeners.forEach((notify) => notify(childId));
  });
}
