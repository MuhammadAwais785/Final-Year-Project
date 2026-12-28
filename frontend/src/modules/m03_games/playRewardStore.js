import AsyncStorage from '../../storage/protectedStorage';
import createKeyedQueue from '../../utils/createKeyedQueue';
import { validPlayReward } from '../../../../backend/src/shared/trophyPolicy';

const enqueue = createKeyedQueue();
const key = (childId) => `@silent_screen/play_rewards/${childId}`;

// Only touch matching and balloon rounds live here. Keep speech awards
// derived from their sessions so that a retried sync never creates a copy.
async function read(childId) {
  const raw = await AsyncStorage.getItem(key(childId));
  if (!raw) return [];
  const rows = JSON.parse(raw);
  if (!Array.isArray(rows)) throw new Error('Cannot read play rewards');
  return rows.filter((row) => validPlayReward(row) && row.childId === childId);
}

const write = (childId, rows) => AsyncStorage.setItem(key(childId), JSON.stringify(rows));
export const getPlayRewards = (childId) => childId ? enqueue(childId, () => read(childId)) : Promise.resolve([]);

export function savePlayReward(row) {
  const { childId } = row;
  if (!childId || !validPlayReward(row)) return Promise.reject(new Error('Invalid play reward'));
  return enqueue(childId, async () => {
    const rows = await read(childId);
    if (rows.some((entry) => entry.clientId === row.clientId)) return;
    await write(childId, [...rows, { ...row, synced: false }]);
  });
}

export async function pendingPlayRewards(childId) {
  return (await getPlayRewards(childId)).filter((entry) => !entry.synced);
}

export function markPlaySynced(childId, clientIds) {
  const ids = new Set(clientIds);
  return enqueue(childId, async () => {
    const rows = await read(childId);
    await write(childId, rows.map((row) => ids.has(row.clientId) ? { ...row, synced: true } : row));
  });
}

export function restorePlayRewards(childId, remote, isActive = () => true) {
  if (!childId || !Array.isArray(remote) || remote.some((r) => !validPlayReward(r) || r.childId !== childId)) {
    return Promise.reject(new Error('Invalid play reward history'));
  }
  return enqueue(childId, async () => {
    const rows = await read(childId);
    const ids = new Set(rows.map((r) => r.clientId));
    const before = rows.length;
    for (const { clientId, mode, turns, stars, endedAt, durationMs } of remote) {
      if (ids.has(clientId)) continue;
      ids.add(clientId);
      rows.push({ childId, clientId, mode, turns, stars, endedAt, durationMs, synced: true });
    }
    if (rows.length !== before && isActive()) await write(childId, rows);
  });
}
