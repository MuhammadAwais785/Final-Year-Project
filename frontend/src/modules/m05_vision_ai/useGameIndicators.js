import { useCallback, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { aggregateStress, buildStressSummary } from './visionMonitor';
import { saveStressSummary } from './stressStore';
import { shouldStartBreak } from '../m07_intervention/shouldStartBreak';

async function saveVisit({ childId, activity, indicators }, onSaved) {
  if (!indicators.length) return;
  const summary = await buildStressSummary({ childId, activity, indicators });
  if (!summary) return;
  await saveStressSummary(childId, summary);
  await onSaved?.();
}

// Only a separate expression source can supply this window. This hook never
// requests camera access or interprets a head turn as an emotional signal.
export default function useGameIndicators(childId, activity, onBreak, onSaved) {
  const visit = useRef(null);
  useFocusEffect(useCallback(() => {
    if (!childId) return undefined;
    const current = { childId, activity, indicators: [], triggered: false };
    visit.current = current;
    return () => {
      visit.current = null;
      saveVisit(current, onSaved).catch(() => {});
    };
  }, [childId, activity, onSaved]));

  return useCallback((indicators, canShare) => {
    const current = visit.current;
    if (!current || current.childId !== childId || current.activity !== activity || current.triggered) return;
    current.indicators = canShare === true ? indicators : [];
    const { startBreak, stressedActivity } = shouldStartBreak(indicators, activity);
    if (!startBreak) return;
    const summary = aggregateStress(current.indicators);
    // A finished or already paused turn may decline a late camera callback.
    current.triggered = onBreak({
      stressedActivity, startedAt: Date.now(),
      avgStress: summary?.avgStress ?? null, peakStress: summary?.peakStress ?? null,
    }) !== false;
  }, [childId, activity, onBreak]);
}
