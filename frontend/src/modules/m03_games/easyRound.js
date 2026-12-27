import { ACTIVITIES, GAME } from '../../utils/constants';
import { colourItemIds } from './colourContent';
import { objectItemIds } from './objectNamingContent';
import { soundItemIds } from './soundContent';

const firstLevel = new Map([
  [ACTIVITIES.OBJECT_NAMING, objectItemIds],
  [ACTIVITIES.COLOUR_MATCHING, colourItemIds],
  [ACTIVITIES.SOUND_IMITATION, soundItemIds],
]);

// A short round after a calming break owns its list. Never expose the frozen catalog.
export function easyRoundFor(activityId) {
  const itemIds = firstLevel.get(activityId);
  return itemIds ? { itemIds: [...itemIds(1)], roundSize: GAME.EASY_ROUND_SIZE } : null;
}
