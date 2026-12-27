import { NAMING_VERSION, namingItems } from '../../../../backend/src/shared/namingCatalog';
import { makeWordItem } from './itemShape';
import { practiceAge } from './practiceAge';

export { hintText } from './itemShape';

// The stable picture ID also identifies the local artwork and saved attempts.
// Keep spoken aliases separate from the two words shown on the card.
export const OBJECT_NAMING = {
  version: NAMING_VERSION,
  items: namingItems.map(({ id, level, skill, minAge, en, ur }) => ({
    ...makeWordItem(id, en, ur, level), icon: id, skill, minAge,
  })),
};

const byId = new Map(OBJECT_NAMING.items.map((item) => [item.id, item]));
export const objectItem = (id) => byId.get(id);

// An unknown age gets the core pictures. Older profiles still practise those
// words alongside the extra vocabulary in their current level.
export function objectItemIds(level = 1, age) {
  const years = practiceAge(age);
  return OBJECT_NAMING.items
    .filter((item) => item.level === level && item.minAge <= years)
    .map((item) => item.id);
}
