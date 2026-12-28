import { AppState } from 'react-native';
import { VOICE } from '../../utils/constants';
import clipPlayer, { playClipToEnd } from './clipPlayer';
import deviceSpeech from './deviceSpeech';
import { speakOffline } from './offlineVoice';
import urduClips from './urduClips';

// One owner from the start of voice lookup through the last audio frame.
// A clip that fails to decode may fall back to local synthesis. A cancelled
// line must never start a second player or interrupt a newer prompt.
export function createDoctorVoice(speech = deviceSpeech, { clips = urduClips, player = clipPlayer } = {}) {
  let current = null;

  const stopEngine = async () => {
    try { await speech?.stop(); } catch { /* device engine is unavailable */ }
  };

  const stopSpeaking = async (owner) => {
    // A late blur/unmount from another screen must not stop a newer line.
    if (owner && current && current.owner !== owner) return;
    const request = current;
    current = null;
    request?.abort();
    await stopEngine();
  };

  const play = async (request, text, language, { soft, personalized, reference, slow, playbackRate = 1 }) => {
    const volume = soft ? VOICE.SOFT_VOLUME : 1;
    const rate = slow ? VOICE.SLOW_RATE : playbackRate;
    // The reference and spoken model share cancellation, so a replay or
    // background transition cannot leave a second voice playing over the mic.
    if (reference != null) {
      await playClipToEnd(player, reference, volume, request, rate);
      if (!request.live()) return false;
    }
    const clip = language === 'ur' && !personalized ? clips[text] : null;
    if (clip != null) {
      if (await playClipToEnd(player, clip, volume, request, rate)) return true;
      if (!request.live()) return false;
    }
    return speakOffline(speech, text, language, { soft, volume, playbackRate: rate }, request);
  };

  const speakPrompt = async (text, language, options = {}) => {
    const { isActive = () => true } = options;
    if (!text?.trim() || !['ur', 'en'].includes(language) || !isActive()) return false;
    if (AppState.currentState && AppState.currentState !== 'active') return false;
    const previous = current;
    previous?.abort();
    let settle;
    const cancelled = new Promise((resolve) => { settle = resolve; });
    const request = {
      owner: options.owner,
      cancelled: false,
      live: () => current === request && !request.cancelled && isActive(),
      abort() {
        request.cancelled = true;
        request.cancel?.();
        settle(false);
      },
      stopIfIdle() { if (!current) stopEngine(); },
    };
    current = request;
    const background = AppState.addEventListener('change', (next) => {
      if (next !== 'active' && current === request) stopSpeaking();
    });
    const timer = setTimeout(() => {
      if (current === request) stopSpeaking();
    }, VOICE.TIMEOUT_MS);
    try {
      if (previous) await Promise.race([stopEngine(), cancelled]);
      if (!request.live()) return false;
      const played = await Promise.race([play(request, text, language, options), cancelled]);
      return played === true && request.live();
    } catch { return false; }
    finally {
      clearTimeout(timer);
      background?.remove();
      if (current === request) current = null;
    }
  };

  const speakLine = async (...args) => { await speakPrompt(...args); };
  return { speakLine, speakPrompt, stopSpeaking };
}

export default createDoctorVoice();
