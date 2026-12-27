import { Platform } from 'react-native';
import { VOICE } from '../../utils/constants';

const PREFERRED = { en: 'en-us', ur: 'ur-pk' };
const locale = (tag) => String(tag ?? '').replace(/_/g, '-').toLowerCase();

// Prefer the child's regional pronunciation over a different enhanced voice.
// Android already filters by installation and network capability in Kotlin.
function chooseVoice(voices, language) {
  if (!Array.isArray(voices) || !PREFERRED[language]) return null;
  let best = null;
  let bestRank = -1;
  for (const voice of voices) {
    const tag = locale(voice?.language);
    if (tag.split('-')[0] !== language || typeof voice.identifier !== 'string' || !voice.identifier.trim()) continue;
    if (/network/i.test(`${voice.identifier} ${voice.name ?? ''}`)) continue;
    const rank = (tag === PREFERRED[language] ? 2 : 0) + (voice.quality === 'Enhanced' ? 1 : 0);
    if (rank > bestRank) {
      best = voice;
      bestRank = rank;
    }
  }
  return best;
}

// iOS emits completion events with utterance IDs. An event may arrive before
// the promise containing its ID. Ignore events for older lines.
function speakWithEvents(speech, text, options, request) {
  return new Promise((resolve) => {
    const subscriptions = [];
    const early = new Map();
    let id;
    let queued = false;
    const finish = (played) => {
      for (const sub of subscriptions.splice(0)) {
        try { sub.remove(); } catch { /* already removed */ }
      }
      resolve(played);
    };
    request.cancel = () => finish(false);
    const event = (played) => (e) => {
      if (!queued) early.set(e?.id, played);
      else if (id == null || id === e?.id) finish(played);
    };
    try {
      subscriptions.push(speech.onFinish(event(true)));
      subscriptions.push(speech.onStopped(event(false)));
      subscriptions.push(speech.onError(event(false)));
      Promise.resolve(speech.speak(text, options)).then((value) => {
        id = value;
        queued = true;
        if (request.cancelled) {
          request.stopIfIdle();
        } else if (id == null && early.size) {
          finish(early.values().next().value);
        } else if (early.has(id)) finish(early.get(id));
        early.clear();
      }).catch(() => finish(false));
    } catch { finish(false); }
  });
}

// Recheck installed voices for every prompt. A family can change the device's
// offline voices between plays, even while this screen stays mounted.
export async function speakOffline(speech, text, language, { soft, volume, playbackRate = 1 }, request) {
  const selected = chooseVoice(await speech?.getAvailableVoices(language), language);
  if (!selected || !request.live()) return false;
  const { RATE, PITCH } = VOICE.BY_LANGUAGE[language];
  const rate = (Platform.OS === 'ios' ? 0.5 : 1) * (soft ? RATE * 0.9 : RATE) * playbackRate;
  if (speech.speakOffline) {
    return speech.speakOffline(text, language, selected.identifier, rate, PITCH, volume);
  }
  return speakWithEvents(speech, text, {
    language: selected.language, voice: selected.identifier, rate, pitch: PITCH, volume,
  }, request);
}
