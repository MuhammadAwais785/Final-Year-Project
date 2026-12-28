import { useCallback, useEffect, useRef, useState } from 'react';
import useMotionAllowed from '../../hooks/useMotionAllowed';
import * as rewardStore from './rewardStore';

// A visit can span several rounds. The counter accumulates across Play again,
// while the milestone belongs only to the round that reached it.
export function useGameRewards(childId, activity, store = rewardStore) {
  // Resolve the device preference before the answer, outside the reward path.
  const animate = useMotionAllowed();
  const [visitStars, setVisitStars] = useState(0);
  const [milestone, setMilestone] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const round = useRef(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const award = useCallback((stars, at, checkpoint) => {
    if (!stars && (!checkpoint || store !== rewardStore)) return;
    if (stars) setVisitStars((total) => total + stars);
    if (!childId) return;
    const current = round.current;
    const saved = store === rewardStore && checkpoint
      ? store.addStars(childId, stars, at, activity, checkpoint)
      : store.addStars(childId, stars, at, activity);
    saved.then((result) => {
      if (mounted.current && current === round.current && result?.milestoneJustReached) setMilestone(true);
    }).catch(() => {
      if (mounted.current) setSaveFailed(true);
    });
  }, [activity, childId, store]);

  const newRound = () => {
    round.current += 1;
    setMilestone(false);
  };
  return { visitStars, milestone, saveFailed, award, newRound, animate };
}
