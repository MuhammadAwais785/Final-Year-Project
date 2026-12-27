import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useScreenInFront } from '../../navigation/useScreenInFront';
import doctorVoice from './doctorVoice';

// Parent previews only play on request. Discard a pending voice lookup if the
// parent changes the line, locks the phone or leaves the preview.
export default function useVoicePreview(text, language, { disabled, personalized = false } = {}) {
  const inFront = useScreenInFront();
  const current = useRef(null);
  const [status, setStatus] = useState('idle');

  useEffect(() => {
    setStatus('idle');
    if (!inFront || disabled || !text) return undefined;
    const stop = () => {
      const token = current.current;
      if (!token) return;
      current.current = null;
      doctorVoice.stopSpeaking(token);
    };
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') return;
      stop();
      setStatus('idle');
    });
    return () => { stop(); sub?.remove(); };
  }, [inFront, text, language, disabled, personalized]);

  const play = async () => {
    if (current.current || disabled || !inFront || !text) return;
    if (AppState.currentState && AppState.currentState !== 'active') return;
    const token = {};
    current.current = token;
    const isActive = () => current.current === token;
    setStatus('playing');
    const played = await doctorVoice.speakPrompt(text, language, { isActive, personalized, owner: token });
    if (!isActive()) return;
    current.current = null;
    setStatus(played ? 'idle' : 'failed');
  };

  return { play, playing: status === 'playing', failed: status === 'failed' };
}
