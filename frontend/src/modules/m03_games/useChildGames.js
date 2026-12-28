import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { trophySummary } from '../../../../backend/src/shared/trophyPolicy';
import { learningSnapshot } from '../m06_difficulty/learningSnapshot';
import { subscribeProgress } from '../m08_sync/syncHistory';
import { getPlayRewards } from './playRewardStore';
import { getRewards } from './rewardStore';
import { getPracticeHistory } from './sessionStore';

async function loadChildGames(childId, age, language) {
  const [rewards, history, playRewards] = await Promise.all([
    getRewards(childId).catch(() => null),
    getPracticeHistory(childId).catch(() => null),
    getPlayRewards(childId).catch(() => null),
  ]);
  const { sessions = [], trophyArchive } = history ?? {};
  // A failed read must not look like an empty trophy room.
  const trophies = history && playRewards ? trophySummary({
    childId, sessions, trophyArchive, playRewards, tzOffsetMinutes: -new Date().getTimezoneOffset(),
  }) : null;
  const learning = history && await learningSnapshot({ _id: childId, age, language }, history).catch(() => null);
  return { childId, rewards, trophies, sessions, levels: learning?.path.plans ?? {},
    recommended: learning?.path.recommended };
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
    const unsubscribe = subscribeProgress(childId, refresh);
    return () => { unsubscribe(); request.current += 1; };
  }, [childId, refresh]));

  return { snapshot: snapshot?.childId === childId ? snapshot : null, refresh };
}
