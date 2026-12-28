import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { createClientId } from '../../utils/helpers';
import { loadConsent } from '../m01_onboarding/consentStore';
import { saveBreakEvent } from '../m07_intervention/breakStore';
import CalmingBreakScreen, { RestComplete } from '../m07_intervention/CalmingBreakScreen';

async function recordBreak(childId, event, onSaved) {
  if (!childId) return;
  // Permission is required both at capture and when leaving the break.
  const consent = event.avgStress != null ? await loadConsent(childId).catch(() => null) : null;
  const share = consent?.cameraAllowed === true && consent.derivedSyncAllowed === true;
  await saveBreakEvent(childId, event, { localOnly: !share });
  if (share) Promise.resolve().then(() => onSaved?.()).catch(() => {});
}

// Keep the round mounted. Only the visible content changes. No live game
// objects, recognition results or callbacks ever go into route parameters.
export default function useGameBreak({
  childId, activity, voice, breakRef, interrupt, onRecovery, onExit, onSessionSaved, stars,
  isPaused, onResume, onChangeGame, turnOff, language, sessionClientId,
}) {
  const [event, setEvent] = useState(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [resting, setResting] = useState(false);
  const active = useRef(null);
  const lastWrite = useRef(null);
  useEffect(() => () => {
    active.current = null;
    lastWrite.current = null;
  }, [childId]);

  function begin(signal) {
    if (active.current || (AppState.currentState && AppState.currentState !== 'active')) return false;
    if (signal ? !interrupt?.() : !isPaused()) return false;
    const entry = {
      clientId: createClientId(), childId, activity,
      ...(sessionClientId ? { sessionClientId } : {}),
      triggerType: signal ? 'sustained_stress' : 'manual',
      startedAt: signal?.startedAt ?? Date.now(),
      ...(signal?.avgStress != null ? { avgStress: signal.avgStress, peakStress: signal.peakStress } : {}),
    };
    active.current = entry;
    lastWrite.current = null;
    setSaveFailed(false);
    setEvent(entry);
    return true;
  }
  useImperativeHandle(breakRef, () => begin);

  const automatic = event?.triggerType === 'sustained_stress';
  function save(record) {
    if (!record || record.childId !== childId) return;
    lastWrite.current = record;
    setSaveFailed(false);
    recordBreak(childId, record, onSessionSaved).then(() => {
      if (lastWrite.current === record) lastWrite.current = null;
    }).catch(() => {
      if (lastWrite.current === record) setSaveFailed(true);
    });
  }
  const retrySave = saveFailed ? () => save(lastWrite.current) : undefined;

  function finish(completed, { shareable = true, cameraOff = false, ...outcome }) {
    if (active.current !== event || childId !== event.childId) return;
    active.current = null;
    setEvent(null);
    // Saving a log must never delay an exit or block the next activity.
    const endSession = automatic && ['high', 'persistent'].includes(outcome.recovery);
    const record = { ...event, ...outcome, completed: completed && outcome.recovery !== 'persistent',
      endedAt: Math.max(event.startedAt, Date.now()) };
    if (!shareable) {
      delete record.avgStress;
      delete record.peakStress;
    }
    save(record);
    if (!completed) onExit?.();
    else if (endSession) setResting(true);
    else if (automatic) onRecovery?.(stars, cameraOff);
  }

  return {
    actions: {
      retrySave,
      onBreak: () => begin(null),
      onResume: () => { if (!active.current && isPaused()) onResume(); },
      onChangeGame: onChangeGame && (() => { if (!active.current && isPaused()) onChangeGame(); }),
    },
    screen: resting ? <RestComplete language={language} onDone={onChangeGame} onExit={onExit} voice={voice} retrySave={retrySave} />
      : event && event.childId === childId && <CalmingBreakScreen voice={voice} startedAt={event.startedAt} turnOff={turnOff}
      initialStep={automatic ? 'start' : 'breathing'} manual={!automatic}
      onDone={(outcome) => finish(true, outcome)} onExit={(outcome) => finish(false, outcome)} />,
  };
}
