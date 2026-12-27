import { useEffect, useRef, useState } from 'react';
import { contentBand } from '../../../../backend/src/shared/practiceCatalog';
import { goalReachedBy } from '../m01_onboarding/goalMilestone';
import { readLevel } from '../m06_difficulty/nextDifficulty';

// Save once even if Done, exit and unmount race. Only the completed local
// write and level read gate the next round. Sync and goal notices can finish later.
export default function useSpeechSession({
  sessions, child, content, level, adaptive, round, roundRef, done, startedAt, pausedAt, now, onSessionSaved,
}) {
  const mounted = useRef(true);
  const saved = useRef(null);
  const [result, setResult] = useState(null);
  const [milestoneRound, setMilestoneRound] = useState(null);
  const childId = child?._id;

  const save = (state) => {
    if (!childId || saved.current === state || !state.attemptLog.length) return;
    saved.current = state;
    const current = () => mounted.current && roundRef.current === state;
    const payload = {
      activity: content.activity,
      ...(content.focused ? { focused: true } : {}),
      ...(level !== undefined ? { level } : {}),
      ...(adaptive ? { contentBand: contentBand(child.age) } : {}),
      startedAt: startedAt.current,
      endedAt: pausedAt.current ?? now(),
      partial: !state.finished,
      round: state,
    };
    sessions.saveSession(childId, payload).then(async (session) => {
      // Cloud retries are owned by sync, including if a screen has closed.
      Promise.resolve().then(() => onSessionSaved?.(session)).catch(() => {});
      if (!state.finished || !current()) return;
      goalReachedBy(session).then((reached) => {
        if (reached && current()) setMilestoneRound(state);
      }).catch(() => {});
      const plan = adaptive ? await readLevel(sessions.getPracticeHistory, child, content.activity) : null;
      if (current()) setResult({ state, plan });
    }).catch(() => {
      if (current()) setResult({ state, failed: true });
    });
  };

  const saveLatest = useRef(save);
  saveLatest.current = save;
  useEffect(() => {
    if (done) saveLatest.current(round);
  }, [done, round]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      saveLatest.current(roundRef.current);
    };
  }, [roundRef]);

  const completed = result?.state === round;
  return {
    save, goalReached: milestoneRound === round,
    saving: Boolean(done && adaptive && childId && round.attemptLog.length && !completed),
    failed: completed && result.failed,
    nextPlan: completed ? result.plan : null,
    tip: completed && result.plan && result.plan.level === level
      ? content.nextTip?.(result.plan.pending, child?.language === 'ur' ? 'ur' : 'en') : null,
  };
}
