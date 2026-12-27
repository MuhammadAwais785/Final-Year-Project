import { includePending } from '../m06_difficulty/nextDifficulty';
import { createRound, pickPrompts, withReview } from './round';

// Keep baseline, topic and mastery ordering inside the active level's pool.
// Replay uses the newly earned level and avoids the previous round's last item.
export function createPracticeRound({
  content, level, age, itemIds, roundSize, plan, reviewIds, orderPrompts, avoid, random = Math.random,
}) {
  const currentLevel = plan?.level ?? level;
  const ids = itemIds ?? content.itemIds(currentLevel, age);
  const order = (shuffled, size) => {
    if (!avoid && reviewIds?.length) {
      shuffled.sort((a, b) => Number(reviewIds.includes(b)) - Number(reviewIds.includes(a)));
    }
    const ordered = orderPrompts ? orderPrompts(shuffled, size, currentLevel) : shuffled;
    return includePending(ordered, size, plan?.priority);
  };
  const fresh = createRound(pickPrompts(ids, roundSize, random, avoid, order));
  return withReview(fresh, plan?.review?.filter((id) => ids.includes(id)));
}
