import { useEffect, useState } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import { useScreenInFront } from '../navigation/useScreenInFront';

export function useActiveScreen() {
  const inFront = useScreenInFront();
  const [active, setActive] = useState(() => !AppState.currentState || AppState.currentState === 'active');
  useEffect(() => {
    const app = AppState.addEventListener('change', (state) => setActive(state === 'active'));
    return () => app?.remove();
  }, []);
  return inFront && active;
}

export default function useMotionAllowed() {
  const active = useActiveScreen();
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let pending = true;
    const preference = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      pending = false;
      setReduced(value);
    });
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => { if (pending) setReduced(value); })
      .catch(() => {}); // Stay still if the device cannot report its setting.
    return () => {
      pending = false;
      preference?.remove();
    };
  }, []);
  return active && !reduced;
}
