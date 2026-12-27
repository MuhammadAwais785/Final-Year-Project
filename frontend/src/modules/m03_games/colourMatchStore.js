import AsyncStorage from '@react-native-async-storage/async-storage';
import { colourIds } from '../../../../backend/src/shared/colourCatalog';
import createKeyedQueue from '../../utils/createKeyedQueue';

// A bounded table of first choices, separate from speech sessions. No audio,
// text, per-tap history, identifiers of other profiles or timestamps.
const known = new Set(colourIds);
const key = (id) => `@silent_screen/colour_matches/${id}`;
const enqueue = createKeyedQueue();

async function read(childId) {
  const raw = await AsyncStorage.getItem(key(childId));
  if (!raw) return {};
  const saved = JSON.parse(raw);
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) throw new Error('Invalid colour history');
  const counts = {};
  for (const [pair, count] of Object.entries(saved)) {
    const [target, selected] = pair.split('/');
    if (known.has(target) && known.has(selected) && pair === `${target}/${selected}` &&
        Number.isSafeInteger(count) && count > 0) counts[pair] = count;
  }
  return counts;
}

export function recordColourChoice(childId, target, selected) {
  if (!childId || !known.has(target) || !known.has(selected)) {
    return Promise.reject(new Error('Invalid colour choice'));
  }
  return enqueue(childId, async () => {
    const counts = await read(childId);
    const pair = `${target}/${selected}`;
    counts[pair] = (counts[pair] || 0) + 1;
    await AsyncStorage.setItem(key(childId), JSON.stringify(counts));
  });
}

export function getColourMatches(childId) {
  if (!childId) return Promise.resolve(null);
  return enqueue(childId, async () => {
    const counts = await read(childId);
    let total = 0;
    let firstTry = 0;
    const confused = [];
    for (const [pair, count] of Object.entries(counts)) {
      const [target, selected] = pair.split('/');
      total += count;
      if (target === selected) firstTry += count;
      else confused.push({ target, selected, count });
    }
    return total ? { firstTry, total, confused: confused.sort((a, b) => b.count - a.count).slice(0, 3) } : null;
  });
}

// Queue removal behind outstanding writes so a late result cannot restore a deleted profile.
export function removeColourMatches(childId) {
  return enqueue(childId, () => AsyncStorage.removeItem(key(childId)));
}
