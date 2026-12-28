import { includePending } from '../m06_difficulty/nextDifficulty';
import { scoringPolicy } from '../m04_speech_ai/speechPolicy';
import { createRound, pickPrompts, withReview } from './round';
import { prioritisePictures } from './practiceFocus';
import { ACTIVITIES, DIFFICULTY } from '../../utils/constants';

// Keep baseline, topic and mastery ordering inside the active level's pool.
// Replay uses the newly earned level and avoids the previous round's last item.
export function createPracticeRound({
  content, level, age, language, itemIds, roundSize, plan, orderPrompts, avoid, random = Math.random,
  reviewIds = plan?.screeningIds, focusSkills = plan?.goalSkills,
}) {
  const currentLevel = plan?.level ?? level;
  const ids = itemIds ?? content.itemIds(currentLevel, age);
  const review = plan?.review?.filter((id) => ids.includes(id)).slice(0, DIFFICULTY.REVIEW_WORDS) ?? [];
  const pictures = !itemIds && content?.activity === ACTIVITIES.OBJECT_NAMING;
  const focus = pictures && plan?.focusSkill;
  const order = (shuffled, size) => {
    if (!avoid && reviewIds?.length) {
      shuffled.sort((a, b) => Number(reviewIds.includes(b)) - Number(reviewIds.includes(a)));
    }
    let ordered = shuffled;
    if (pictures && focusSkills?.length) ordered = prioritisePictures(shuffled, focusSkills, size);
    else if (orderPrompts) ordered = orderPrompts(shuffled, size, currentLevel);
    const pending = includePending(ordered, size, plan?.priority);
    if (!focus) return pending;
    // Place review items inside the topic quota so they cannot replace both
    // variety slots at the end of a six-picture round.
    const ranked = [...review, ...pending.filter((id) => !review.includes(id))];
    return prioritisePictures(ranked, [focus], size);
  };
  const fresh = createRound(pickPrompts(ids, roundSize, random, avoid, order));
  const round = focus ? fresh : withReview(fresh, review);
  const first = round.promptIds[0];
  const difficulty = currentLevel ?? (first && content?.itemById?.(first)?.level);
  const policy = scoringPolicy({ language, age, level: difficulty, task: content?.speechTask });
  return { ...round, policy };
}
