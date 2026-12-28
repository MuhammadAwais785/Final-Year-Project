import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { trophySummary } from '../../../../backend/src/shared/trophyPolicy';
import { loadLastCompleted } from '../m01_onboarding/baselineStore';
import { getGoals } from '../m01_onboarding/goalsStore';
import { speechMap } from '../m01_onboarding/speechMap';
import { summarizeActivityLevels } from '../m06_difficulty/nextDifficulty';
import { getPlayRewards } from './playRewardStore';
import { practiceFocus, screeningReview } from './practiceFocus';
import { getRewards } from './rewardStore';
import { getPracticeHistory } from './sessionStore';

async function loadChildGames(childId, age, language) {
  const [rewards, history, goals, baseline, playRewards] = await Promise.all([
    getRewards(childId).catch(() => null),
    getPracticeHistory(childId).catch(() => null),
    getGoals(childId).catch(() => null),
    loadLastCompleted(childId).catch(() => null),
    getPlayRewards(childId).catch(() => null),
  ]);
  const { sessions = [], attempts = [], earlier, levelArchive, trophyArchive } = history ?? {};
  // A failed read must not look like an empty trophy room.
  const trophies = history && playRewards ? trophySummary({
    childId, sessions, trophyArchive, playRewards, tzOffsetMinutes: -new Date().getTimezoneOffset(),
  }) : null;
  const map = speechMap(baseline);
  const review = screeningReview(map?.language === language ? map : null, sessions, attempts);
  const levels = {};
  for (const entry of summarizeActivityLevels({ childId, age, sessions, attempts, levelArchive })) {
    levels[entry.activity] = entry;
  }
  const focus = practiceFocus(goals, { childId, sessions, attempts, earlier });
  return { childId, rewards, trophies, levels, focus, sessions, review };
}

export default function useChildGames(child) {
  const { _id: childId, age, language } = child ?? {};
  const [snapshot, setSnapshot] = useState(null);
  const request = useRef(0);
  // Closing the balloon or retrying a failed read can refresh without a navigation event.
  const refresh = useCallback(async () => {
    if (!childId) return;
    const id = ++request.current;
    const next = await loadChildGames(childId, age, language);
    if (id === request.current) setSnapshot(next);
  }, [childId, age, language]);

  useFocusEffect(useCallback(() => {
    refresh();
    return () => { request.current += 1; };
  }, [refresh]));

  return { snapshot: snapshot?.childId === childId ? snapshot : null, refresh };
}
