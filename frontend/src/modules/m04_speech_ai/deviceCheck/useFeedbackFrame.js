import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

// Approximate the first frame after React commits the game feedback bubble.
// An attention invitation can temporarily replace the bubble. Background time
// must never enter the measurement, even if this screen later becomes visible.
export function useFeedbackFrame(mark, inFront, covered) {
  const abandoned = useRef(null);
  useEffect(() => {
    if (!mark || abandoned.current === mark) return undefined;
    if (!inFront || AppState.currentState !== 'active') {
      abandoned.current = mark;
      return undefined;
    }
    let frame;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') abandoned.current = mark;
    });
    if (!covered) {
      frame = requestAnimationFrame(() => {
        if (abandoned.current !== mark && AppState.currentState === 'active') mark();
        subscription.remove();
      });
    }
    return () => {
      if (frame != null) cancelAnimationFrame(frame);
      subscription.remove();
    };
  }, [mark, inFront, covered]);
}
