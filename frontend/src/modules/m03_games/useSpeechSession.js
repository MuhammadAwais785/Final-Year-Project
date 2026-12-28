import { useEffect, useRef, useState } from 'react';
import { completionSticker } from '../../../../backend/src/shared/trophyPolicy';
import { speechRecord } from './roundRecovery';
import { finishCheckpoint } from './rewardStore';
import { goalReachedBy } from '../m01_onboarding/goalMilestone';
import { readLevel } from '../m06_difficulty/nextDifficulty';

// Save once even if Done, exit and unmount race. Only the completed local
// write and level read gate the next round. Sync and goal notices can finish later.
export default function useSpeechSession({
  sessions, child, content, level, plan, round, roundRef, done, startedAt, pausedAt, pausedMs, now, onSessionSaved,
}) {
  const mounted = useRef(true);
  const saved = useRef(null);
  const [result, setResult] = useState(null);
  const [milestoneRound, setMilestoneRound] = useState(null);
  const childId = child?._id;

  const save = (state = roundRef.current) => {
    if (!childId || saved.current === state || !state.attemptLog.length) return;
    saved.current = state;
    const current = () => mounted.current && roundRef.current === state;
    const payload = speechRecord(state, { child, content, plan, level, startedAt, pausedAt, pausedMs }, now());
    sessions.saveSession(childId, payload).then(async (session) => {
      finishCheckpoint(childId, state.clientId).catch(() => {});
      // Cloud retries are owned by sync, including if a screen has closed.
      Promise.resolve().then(() => onSessionSaved?.(session)).catch(() => {});
      if (!state.finished || !current()) return;
      goalReachedBy(session).then((reached) => {
        if (reached && current()) setMilestoneRound(state);
      }).catch(() => {});
      const sticker = completionSticker(session);
      const next = plan ? await readLevel(sessions.getPracticeHistory, child, content.activity).catch(() => null) : null;
      if (current()) setResult({ state, plan: next, sticker, failed: Boolean(plan && !next) });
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
      saveLatest.current();
    };
  }, []);

  const completed = result?.state === round;
  return {
    save, goalReached: milestoneRound === round,
    saving: Boolean(done && childId && round.attemptLog.length && !completed),
    failed: completed && result.failed,
    sticker: completed ? result.sticker : null,
    nextPlan: completed ? result.plan : null,
    tip: completed && result.plan?.pending && result.plan.level === plan?.level
      ? content.nextTip?.(result.plan.pending, child?.language === 'ur' ? 'ur' : 'en') : null,
  };
}
