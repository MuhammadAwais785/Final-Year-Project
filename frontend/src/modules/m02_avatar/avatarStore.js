import AsyncStorage from '@react-native-async-storage/async-storage';
import { validateAvatar } from './validateAvatar';

/** The Doctor's look on the phone, per child (UC-6, BR-9). Cosmetic: nothing here touches games, stars or progress. */
export const DEFAULT_AVATAR = { name: null, background: 'none' };
const cache = new Map(); // last known look per child, so a screen can show it on its first render
const key = (childId) => `@silent_screen/avatar/${childId}`;

/** The look already read or saved this session, if any (no waiting). */
export const peekAvatar = (childId) => cache.get(childId);
/** Empties the session cache (for tests). */
export const clearAvatarCache = () => cache.clear();

/** Returns the explicitly stored valid avatar for this child, or null if none has been saved yet. */
export async function loadSavedAvatar(childId) {
  if (!childId) return null;
  try {
    const raw = await AsyncStorage.getItem(key(childId));
    if (!raw) return null;
    const result = validateAvatar(JSON.parse(raw));
    if (!result?.ok) return null;
    cache.set(childId, result.value);
    return result.value;
  } catch {
    return null;
  }
}

/** The saved avatar, or the default when none is saved or the record is damaged or fails validation. */
export async function getAvatar(childId) {
  if (!childId) return { ...DEFAULT_AVATAR };
  try {
    const raw = await AsyncStorage.getItem(key(childId));
    const result = raw ? validateAvatar(JSON.parse(raw)) : null;
    const value = result?.ok ? result.value : { ...DEFAULT_AVATAR };
    cache.set(childId, value);
    return value;
  } catch {
    return { ...DEFAULT_AVATAR };
  }
}

/** Validates, then saves. Throws (with .errors for invalid input) so bad data never reaches storage. Returns the saved value. */
export async function saveAvatar(childId, avatar) {
  if (!childId) throw new Error('A child is required to save the avatar.');
  const result = validateAvatar(avatar);
  if (!result.ok) throw Object.assign(new Error('Avatar is not valid.'), { errors: result.errors });
  await AsyncStorage.setItem(key(childId), JSON.stringify(result.value));
  cache.set(childId, result.value);
  return result.value;
}
