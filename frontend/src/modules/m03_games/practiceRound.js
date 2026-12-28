import { includePending } from '../m06_difficulty/nextDifficulty';
import { scoringPolicy } from '../m04_speech_ai/speechPolicy';
import { createRound, pickPrompts, withReview } from './round';

// Keep baseline, topic and mastery ordering inside the active level's pool.
// Replay uses the newly earned level and avoids the previous round's last item.
export function createPracticeRound({
  content, level, age, language, itemIds, roundSize, plan, reviewIds, orderPrompts, avoid, random = Math.random,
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
  const round = withReview(fresh, plan?.review?.filter((id) => ids.includes(id)));
  const first = round.promptIds[0];
  const difficulty = currentLevel ?? (first && content?.itemById?.(first)?.level);
  const policy = scoringPolicy({ language, age, level: difficulty, task: content?.speechTask });
  return { ...round, policy };
}
