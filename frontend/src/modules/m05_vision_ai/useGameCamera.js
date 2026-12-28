import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { createIndicatorVisit } from './indicatorVisit';
import { subscribeHeadPose } from './headPoseSource';

const GameVisionContext = createContext(null);

// A game visit can mount several different rounds. Turning off the camera
// must survive those transitions, but must never change the parent's choice.
export function GameVisionProvider({ childId, onIndicators, children, initiallyOff = false }) {
  const [off, setOff] = useState(initiallyOff);
  const value = useMemo(() => ({ childId, onIndicators, off, setOff }), [childId, onIndicators, off]);
  return <GameVisionContext.Provider value={value}>{children}</GameVisionContext.Provider>;
}

export function useGameCamera(childId, enabled, onSaved, sessionClientId) {
  const game = useContext(GameVisionContext);
  // Standalone activities such as the balloon exercise have no game route.
  const [disabledFor, disable] = useState(null);
  const [status, setStatus] = useState('checking');
  const [historyErrorFor, setHistoryErrorFor] = useState(null);
  const stop = useRef(null);
  const saved = useRef(onSaved);
  saved.current = onSaved;
  const turnedOff = game ? game.off : disabledFor === childId;
  const active = !!childId && enabled && !turnedOff && (!game || game.childId === childId);
  const onIndicators = game?.onIndicators;

  const start = useCallback((session) => {
    if (!active) return () => {};
    stop.current?.();
    // The balloon exercise has its own camera lifecycle and no speech activity.
    const standalone = !onIndicators && sessionClientId
      ? createIndicatorVisit(childId, null, saved.current) : null;
    const receive = onIndicators || standalone?.receive;
    const unsubscribe = subscribeHeadPose(childId, {
      onSample: session.onSample, onStatus: setStatus, onReset: session.interrupt,
      onIndicators: (rows, share) => receive?.(rows, share, sessionClientId),
      onSaved: saved.current,
      onHistoryError: () => setHistoryErrorFor(childId),
    });
    const close = () => {
      if (stop.current !== close) return;
      stop.current = null;
      session.close();
      unsubscribe();
      standalone?.close();
    };
    stop.current = close;
    return close;
  }, [active, childId, onIndicators, sessionClientId]);

  function turnOff() {
    stop.current?.();
    if (game) game.setOff(true);
    else disable(childId);
  }

  return { active, start, turnOff, historyError: !!childId && historyErrorFor === childId,
    status: turnedOff ? 'gameOff' : active ? status : 'idle' };
}
