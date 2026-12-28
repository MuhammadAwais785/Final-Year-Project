import AsyncStorage from '@react-native-async-storage/async-storage';
import createKeyedQueue from '../../../utils/createKeyedQueue';
import { DEFAULT_SOUND, soundById } from '../calmSounds';

const key = (childId) => `@silent_screen/break_sound/${childId}`;
const enqueue = createKeyedQueue();

// Use the same per-profile queue for saves, the next game and profile deletion.
export function loadBreakSound(childId) {
  if (!childId) return Promise.resolve(DEFAULT_SOUND);
  return enqueue(childId, async () => {
    const id = await AsyncStorage.getItem(key(childId));
    return soundById(id) ?? DEFAULT_SOUND;
  });
}

export function saveBreakSound(childId, soundId) {
  if (!childId || !soundById(soundId)) return Promise.reject(new Error('Invalid break sound selection'));
  return enqueue(childId, () => AsyncStorage.setItem(key(childId), soundId));
}

export function removeBreakSound(childId) {
  return enqueue(childId, () => AsyncStorage.removeItem(key(childId)));
}
