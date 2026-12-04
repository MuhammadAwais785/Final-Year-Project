import { useCallback, useEffect, useRef, useState } from 'react';
import doctorVoice from './doctorVoice';

/**
 * Lets a screen speak the Doctor's lines (FR-5) and know when he is speaking, for the avatar bounce.
 * Speech stops when the screen goes away. `voice` is injectable for tests.
 */
export function useDoctorVoice(language, voice = doctorVoice) {
  const [count, setCount] = useState(0);
  const mountedRef = useRef(true);

  const say = useCallback((text, options) => {
    if (!text) return Promise.resolve();
    setCount((c) => c + 1);
    return Promise.resolve(voice.speakLine(text, language, options)).catch(() => {}).then(() => {
      if (mountedRef.current) setCount((c) => c - 1);
    });
  }, [voice, language]);

  const stop = useCallback(() => Promise.resolve(voice.stopSpeaking()).catch(() => {}), [voice]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stop();
    };
  }, [stop]);

  return { speaking: count > 0, say, stop };
}

/** Speaks `text` once each time it changes (when the bubble appears) and gives a replay button handler. */
export function useDoctorLine(text, language, { voice, soft = false } = {}) {
  const { speaking, say, stop } = useDoctorVoice(language, voice);
  useEffect(() => { say(text, { soft }); }, [say, text, soft]);
  const replay = useCallback(() => say(text, { soft }), [say, text, soft]);
  return { speaking, replay, say, stop };
}
