import { useEffect, useState } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import { useScreenInFront } from '../navigation/useScreenInFront';

export default function useMotionAllowed() {
  const inFront = useScreenInFront();
  const [active, setActive] = useState(() => !AppState.currentState || AppState.currentState === 'active');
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
    const app = AppState.addEventListener('change', (state) => setActive(state === 'active'));
    return () => {
      pending = false;
      preference?.remove();
      app?.remove();
    };
  }, []);
  return inFront && active && !reduced;
}
