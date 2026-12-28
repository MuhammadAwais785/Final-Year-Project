import { useEffect, useRef, useState } from 'react';
import { openCameraSession } from '../m05_vision_ai/cameraSession';
import { createRecoveryCheck } from './recovery';

// Only an automatically interrupted round can request a recheck. No new
// permission prompt, attention totals or Doctor invitations during a break.
export default function useRecoveryCheck(childId, startedAt, active, onPersistent, turnOff) {
  const current = useRef(null);
  const finish = useRef(onPersistent);
  finish.current = onPersistent;
  const [off, setOff] = useState(false);
  const [status, setStatus] = useState('idle');
  const enabled = !!childId && !!startedAt && active && !off;
  useEffect(() => {
    if (!enabled) return undefined;
    const check = createRecoveryCheck(startedAt, () => finish.current());
    const close = openCameraSession(childId, {
      onObservation: check.observe, onReset: check.reset, onStatus: setStatus,
    });
    current.current = { check, close };
    return () => {
      current.current = null;
      close();
    };
  }, [childId, startedAt, enabled]);

  function disable() {
    current.current?.close();
    current.current = null;
    setOff(true);
    turnOff?.();
  }
  return {
    cameraActive: enabled && ['checking', 'starting', 'on', 'unreliable'].includes(status),
    disable,
    result: () => current.current?.check.result() ?? { recovery: 'unknown', shareable: !off, cameraOff: off },
  };
}
