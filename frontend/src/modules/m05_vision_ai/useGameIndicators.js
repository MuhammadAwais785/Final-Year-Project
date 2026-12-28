import { useCallback, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { createIndicatorVisit } from './indicatorVisit';

export default function useGameIndicators(childId, activity, onBreak, onSaved) {
  const visit = useRef(null);
  useFocusEffect(useCallback(() => {
    if (!childId) return undefined;
    const current = createIndicatorVisit(childId, activity, onSaved);
    visit.current = { childId, activity, current };
    return () => {
      visit.current = null;
      current.close();
    };
  }, [childId, activity, onSaved]));

  return useCallback((indicators, canShare, sessionClientId) => {
    const owner = visit.current;
    if (owner && owner.childId === childId && owner.activity === activity) {
      owner.current.receive(indicators, canShare, sessionClientId, onBreak);
    }
  }, [childId, activity, onBreak]);
}
