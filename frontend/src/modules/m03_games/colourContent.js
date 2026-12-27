import { COLOUR_VERSION, colourItems } from '../../../../backend/src/shared/colourCatalog';
import { ACTIVITIES, practiceIds } from '../../../../backend/src/shared/practiceCatalog';
import { makeWordItem } from './itemShape';

export const COLOUR_MATCHING = {
  version: COLOUR_VERSION,
  items: colourItems.map(({ id, swatch, en, ur, level, minAge }) => ({
    ...makeWordItem(id, en, ur, level), swatch, minAge,
    shape: ['square', 'circle', 'leaf'][level - 1],
  })),
};

const byId = new Map(COLOUR_MATCHING.items.map((item) => [item.id, item]));
export const colourItem = (id) => byId.get(id);

export function colourItemIds(level = 1, age) {
  return practiceIds(ACTIVITIES.COLOUR_MATCHING, level, age);
}

const firstColours = new Set(['red', 'blue', 'green', 'yellow']);
const secondary = new Set(['orange', 'purple', 'pink', 'brown']);

// The shared shuffle owns randomness and repeat prevention. Reserve up to
// four of six places for the current lesson and leave space for revision.
export function orderColours(shuffled, size, level) {
  const current = shuffled.filter((id) => level === 1
    ? firstColours.has(id) : colourItem(id).level === level);
  const limit = Math.ceil(size * 2 / 3);
  const priority = current.slice(0, level === 2 ? Math.ceil(limit / 2) : limit);
  if (level === 2) {
    priority.push(...shuffled.filter((id) => secondary.has(id)).slice(0, limit - priority.length));
  }
  return [...priority, ...shuffled.filter((id) => !priority.includes(id))];
}
