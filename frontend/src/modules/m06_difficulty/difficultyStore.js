import AsyncStorage from '@react-native-async-storage/async-storage';
import { ACTIVITIES, LEVELS } from '../../../../backend/src/shared/practiceCatalog';
import createKeyedQueue from '../../utils/createKeyedQueue';

const key = (id) => '@silent_screen/difficulty/' + id;
const enqueue = createKeyedQueue();
const activities = Object.values(ACTIVITIES);

// A parent may pin an already open level on this phone. The setting cannot
// grant mastery, and every launch revalidates it against the child's history.
export function loadPreferences(childId) {
  if (!childId) return Promise.resolve({});
  return enqueue(childId, async () => {
    const raw = await AsyncStorage.getItem(key(childId));
    if (!raw) return {};
    let saved;
    try { saved = JSON.parse(raw); } catch { return {}; }
    if (saved?.childId !== childId) return {};
    return Object.fromEntries(activities.filter((id) => LEVELS.includes(saved.levels?.[id]))
      .map((id) => [id, saved.levels[id]]));
  });
}

export function savePreferences(childId, selections, progress) {
  if (!childId) throw new Error('Select a profile');
  const levels = {};
  for (const activity of activities) {
    const level = selections[activity];
    if (level == null) continue;
    if (!LEVELS.includes(level) || !progress[activity]?.unlocked.includes(level)) {
      throw new Error('Locked level');
    }
    levels[activity] = level;
  }
  return enqueue(childId, async () => {
    await AsyncStorage.setItem(key(childId), JSON.stringify({ childId, levels }));
    return levels;
  });
}

export const removePreferences = (childId) => enqueue(childId, () => AsyncStorage.removeItem(key(childId)));
