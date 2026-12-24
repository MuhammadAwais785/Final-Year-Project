import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { NavigationContext } from '@react-navigation/native';
import doctorVoice from './doctorVoice';

/** Is this screen the one in front? A screen left behind stays mounted, so it must not speak. True outside a navigator. */
export function useScreenInFront() {
  const navigation = useContext(NavigationContext);
  const [inFront, setInFront] = useState(() => navigation?.isFocused?.() ?? true);
  useEffect(() => {
    if (!navigation?.addListener) return undefined;
    setInFront(navigation.isFocused());
    const subs = [navigation.addListener('focus', () => setInFront(true)), navigation.addListener('blur', () => setInFront(false))];
    return () => subs.forEach((off) => off());
  }, [navigation]);
  return inFront;
}

/**
 * Lets a screen speak the Doctor's lines (FR-5) and know when he is speaking, for the avatar bounce.
 * Speech stops when the screen goes away, and a screen behind another one stays silent. `voice` is injectable for tests.
 */
export function useDoctorVoice(language, voice = doctorVoice) {
  const [count, setCount] = useState(0);
  const mountedRef = useRef(true);
  const inFront = useScreenInFront();
  const inFrontRef = useRef(inFront);
  inFrontRef.current = inFront;

  const say = useCallback((text, options) => {
    if (!text || !inFrontRef.current) return Promise.resolve();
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

  return { speaking: count > 0, say, stop, inFront };
}

/** Speaks `text` once each time it changes (when the bubble appears) and gives a replay button handler. A change behind another screen is spoken when this one is shown. */
export function useDoctorLine(text, language, { voice, soft = false } = {}) {
  const { speaking, say, stop, inFront } = useDoctorVoice(language, voice);
  const spokenRef = useRef(null); // coming back from a game does not repeat the same greeting
  useEffect(() => {
    if (!inFront || spokenRef.current === text) return;
    spokenRef.current = text;
    say(text, { soft });
  }, [say, text, soft, inFront]);
  const replay = useCallback(() => say(text, { soft }), [say, text, soft]);
  return { speaking, replay, say, stop };
}
