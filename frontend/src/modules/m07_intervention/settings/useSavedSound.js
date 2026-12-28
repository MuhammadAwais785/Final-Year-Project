import { useEffect, useState } from 'react';
import { DEFAULT_SOUND } from '../calmSounds';
import { loadBreakSound } from './soundPreference';

// Wait for this child's setting before starting a loop. A read failure
// leaves breathing available with Rain and gives the editor a retry action.
export default function useSavedSound(childId) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!childId) return undefined;
    let live = true;
    loadBreakSound(childId).then((sound) => {
      if (live) setResult({ childId, sound });
    }).catch(() => {
      if (live) setResult({ childId, sound: DEFAULT_SOUND, failed: true });
    });
    return () => { live = false; };
  }, [childId, attempt]);

  const current = result?.childId === childId ? result : null;
  return {
    sound: childId ? current?.sound : DEFAULT_SOUND,
    failed: current?.failed,
    retry: () => { setResult(null); setAttempt((n) => n + 1); },
  };
}
