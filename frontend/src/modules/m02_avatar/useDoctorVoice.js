import { useCallback, useEffect, useRef, useState } from 'react';
import { useScreenInFront } from '../../navigation/useScreenInFront';
import doctorVoice from './doctorVoice';

/**
 * Lets a screen speak the Doctor's lines (FR-5) and signal when to animate his speech.
 * Speech stops when the screen goes away, and a screen behind another one stays silent. `voice` is injectable for tests.
 */
export function useDoctorVoice(language, voice = doctorVoice, playbackRate = 1) {
  const [count, setCount] = useState(0);
  const mountedRef = useRef(true);
  const owner = useRef({});
  const inFront = useScreenInFront();
  const inFrontRef = useRef(inFront);
  inFrontRef.current = inFront;

  const say = useCallback((text, options) => {
    if (!text || !mountedRef.current || !inFrontRef.current) return Promise.resolve();
    setCount((c) => c + 1);
    const request = { ...options, owner: owner.current };
    if (playbackRate !== 1) request.playbackRate = playbackRate;
    return Promise.resolve(voice.speakLine(text, language, request)).catch(() => {}).then(() => {
      if (mountedRef.current) setCount((c) => c - 1);
    });
  }, [voice, language, playbackRate]);

  const stop = useCallback(() => Promise.resolve(voice.stopSpeaking(owner.current)).catch(() => {}), [voice]);

  useEffect(() => {
    if (!inFront) return undefined;
    return () => { stop(); };
  }, [inFront, stop]);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  return { speaking: count > 0, say, stop, inFront };
}

/** Speaks `text` once each time it changes (when the bubble appears) and gives a replay button handler. A change behind another screen is spoken when this one is shown. */
export function useDoctorLine(text, language, { voice, soft = false, personalized = false } = {}) {
  const { speaking, say, stop, inFront } = useDoctorVoice(language, voice);
  const spokenRef = useRef(null); // coming back from a game does not repeat the same greeting
  const pending = useRef(null);
  const replay = useCallback(() => {
    if (!text || !inFront) return Promise.resolve();
    const token = {};
    pending.current = token;
    return say(text, { soft, personalized, isActive: () => pending.current === token });
  }, [say, text, inFront, soft, personalized]);

  useEffect(() => {
    if (!text || !inFront) return undefined;
    if (spokenRef.current !== text) {
      spokenRef.current = text;
      replay();
    }
    // A delayed device voice lookup must not start a stale line after blur.
    return () => { pending.current = null; };
  }, [replay, text, inFront]);

  const stopLine = useCallback(() => {
    pending.current = null;
    return stop();
  }, [stop]);
  return { speaking, replay, stop: stopLine, say, inFront };
}
