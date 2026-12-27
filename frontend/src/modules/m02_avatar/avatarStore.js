import AsyncStorage from '@react-native-async-storage/async-storage';
import { validateAvatar } from './validateAvatar';

/** UC-6, BR-9. Missing appearance means the original coat and stethoscope. */
export const DEFAULT_AVATAR = Object.freeze({ name: null, background: 'none' });
const cache = new Map();
const listeners = new Map();
const writes = new Map();
const key = (childId) => `@silent_screen/avatar/${childId}`;

export function subscribeAvatar(childId, listener) {
  const group = listeners.get(childId) || new Set();
  listeners.set(childId, group);
  group.add(listener);
  return () => {
    group.delete(listener);
    if (!group.size) listeners.delete(childId);
  };
}

export const peekAvatar = (childId) => cache.get(childId);
export const clearAvatarCache = () => cache.clear();

export async function forgetAvatar(childId) {
  await writes.get(childId)?.catch(() => {});
  cache.delete(childId);
  listeners.get(childId)?.forEach((listener) => listener(DEFAULT_AVATAR));
}

function publish(childId, value) {
  cache.set(childId, value);
  listeners.get(childId)?.forEach((listener) => listener(value));
  return value;
}

// Keep "no local record" distinct from a parent explicitly saving Reset.
// Sync may restore a remote look only in the first case.
export async function loadSavedAvatar(childId) {
  if (!childId) return null;
  const before = cache.get(childId);
  const raw = await AsyncStorage.getItem(key(childId));
  const current = cache.get(childId);
  if (before !== current) return current && current !== DEFAULT_AVATAR ? current : null;
  if (!raw) {
    if (before !== DEFAULT_AVATAR) publish(childId, DEFAULT_AVATAR);
    return null;
  }
  const result = validateAvatar(JSON.parse(raw));
  if (!result.ok) throw new Error('Invalid saved avatar');
  if (before && before !== DEFAULT_AVATAR && JSON.stringify(before) === JSON.stringify(result.value)) return before;
  return publish(childId, result.value);
}

export async function getAvatar(childId) {
  try {
    return (await loadSavedAvatar(childId)) ?? DEFAULT_AVATAR;
  } catch {
    return DEFAULT_AVATAR;
  }
}

// Serialize restores with edits. Sync supplies the record it read before
// requesting data (null for a new device). A later local edit always wins.
export async function saveAvatar(childId, avatar, { expected, isActive } = {}) {
  if (!childId) throw new Error('A child is required to save the avatar.');
  const result = validateAvatar(avatar);
  if (!result.ok) throw Object.assign(new Error('Avatar is not valid.'), { errors: result.errors });
  const saving = (writes.get(childId) || Promise.resolve()).catch(() => {}).then(async () => {
    if (expected !== undefined) {
      const existing = await loadSavedAvatar(childId);
      if (JSON.stringify(existing) !== JSON.stringify(expected)) return existing;
    }
    if (isActive && !isActive()) throw new Error('Avatar sync no longer active');
    await AsyncStorage.setItem(key(childId), JSON.stringify(result.value));
    return publish(childId, result.value);
  });
  writes.set(childId, saving);
  try {
    return await saving;
  } finally {
    if (writes.get(childId) === saving) writes.delete(childId);
  }
}
