import Speech from '@mhpdev/react-native-speech';
import { Platform } from 'react-native';
import { LANGUAGES, VOICE } from '../../utils/constants';
import clipPlayer from './clipPlayer';
import urduClips from './urduClips';

// Preferred locale per child language; any voice with the same language prefix is accepted.
const PREFERRED = { [LANGUAGES.URDU]: 'ur-PK', [LANGUAGES.ENGLISH]: 'en-US' };
const norm = (tag) => String(tag ?? '').replace('_', '-').toLowerCase();
// Best voice first: one that works offline (Android names network voices "...-network"; offline-first, no lag without internet),
// then Enhanced quality, then the preferred locale.
const networkVoice = (v) => /network/i.test(`${v.identifier ?? ''} ${v.name ?? ''}`);
const rank = (v, preferred) => (networkVoice(v) ? 0 : 4)
  + (v.quality === 'Enhanced' ? 2 : 0)
  + (norm(v.language) === norm(preferred) ? 1 : 0);

/**
 * Doctor voice (FR-5, SI-3, R-07): pre-made Urdu clips when the exact line has one (the phone's Urdu voice
 * mispronounces words), otherwise text-to-speech. Nothing is recorded or stored (BR-20).
 * Every method is safe to call at any time and never rejects: if there is no voice the line is
 * simply not spoken and the screen stays text-only. `speechImpl`, `clips` (exact Urdu text -> asset) and
 * `player` are injectable for tests.
 */
export function createDoctorVoice(speechImpl = Speech, { clips = urduClips, player = clipPlayer } = {}) {
  const locales = new Map(); // cache the chosen voice only after a successful lookup
  const active = new Set(); // finish callbacks of lines still speaking
  const clipStops = new Set(); // stop functions of clips still playing

  const localeFor = async (language) => {
    const lang = language === LANGUAGES.URDU ? LANGUAGES.URDU : LANGUAGES.ENGLISH;
    if (locales.has(lang)) return locales.get(lang);
    try {
      const voices = await speechImpl.getAvailableVoices(lang);
      const matches = (Array.isArray(voices) ? voices : []).filter((v) => norm(v?.language).split('-')[0] === lang);
      const best = matches.reduce((top, v) => (!top || rank(v, PREFERRED[lang]) > rank(top, PREFERRED[lang]) ? v : top), null); // first wins ties
      const locale = best ? { language: best.language, voice: best.identifier, network: networkVoice(best) } : null;
      locales.set(lang, locale);
      return locale;
    } catch {
      return null; // not cached: a later call may succeed
    }
  };

  /** True when the device has a voice for the language (checked once per language). */
  const hasVoice = async (language) => Boolean(await localeFor(language));

  /** Stops any speech now and settles every pending speakLine. */
  const stopSpeaking = async () => {
    const pending = [...active];
    clipStops.forEach((stopClip) => stopClip());
    try { await speechImpl.stop(); } catch { /* nothing to stop */ }
    pending.forEach((finish) => finish());
  };

  /** Plays a clip and resolves true when it ended, was stopped or timed out; false when it could not play. */
  const playClip = (clip, soft) => new Promise((resolve) => {
    let done = false;
    let timer;
    let handle = null;
    const stopClip = () => { try { handle?.stop(); } catch { /* already finished */ } };
    const finish = (played = true) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      active.delete(finish);
      clipStops.delete(stopClip);
      stopClip();
      resolve(played);
    };
    active.add(finish);
    clipStops.add(stopClip);
    timer = setTimeout(finish, VOICE.TIMEOUT_MS);
    Promise.resolve(player.play(clip, { volume: soft ? VOICE.SOFT_VOLUME : 1, onEnd: () => finish() })).then((result) => {
      handle = result;
      if (done) stopClip(); // stopped while loading
    }).catch(() => finish(false));
  });

  /**
   * Speaks one line in the child's language. Resolves when it finishes, is stopped, fails,
   * has no voice, or after VOICE.TIMEOUT_MS. `soft` is quieter and slower (calm breathing, BR-30).
   */
  const speakPrompt = async (text, language, { soft = false, personalized = false, isActive = () => true } = {}) => {
    try {
      if (!text || !isActive()) return false;
      const clip = language === LANGUAGES.URDU ? clips[text] : undefined;
      if (clip != null) {
        if (active.size) await stopSpeaking(); // one line at a time
        if (!isActive()) return false;
        if (await playClip(clip, soft)) return true;
      }
      const picked = await localeFor(language);
      if (!picked || !isActive()) return false;
      // Never select an explicitly network-labelled voice or an unspecified
      // default for a child's name. The greeting stays visible as text.
      if (personalized && (picked.network || !picked.voice)) return false;
      const { RATE, PITCH } = VOICE.BY_LANGUAGE[language === LANGUAGES.URDU ? LANGUAGES.URDU : LANGUAGES.ENGLISH];
      if (active.size) await stopSpeaking(); // one line at a time
      if (!isActive()) return false;
      return await new Promise((resolve) => {
        let id = null;
        let idKnown = false;
        let done = false;
        const early = new Map(); // events that arrived before speak() gave us the id
        const subs = [];
        let timer;
        const finish = (played = false) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          subs.forEach((s) => { try { s?.remove?.(); } catch { /* already removed */ } });
          active.delete(finish);
          resolve(played);
        };
        const onEvent = (played) => (e) => {
          if (!idKnown) early.set(e?.id, played);
          else if (id == null || e?.id === id) finish(played);
        };
        active.add(finish);
        try {
          subs.push(speechImpl.onFinish(onEvent(true)), speechImpl.onStopped(onEvent(false)), speechImpl.onError(onEvent(false)));
        } catch { /* events unavailable: the timeout covers it */ }
        timer = setTimeout(() => {
          finish();
          try { speechImpl.stop?.()?.catch?.(() => {}); } catch { /* a failing stop must not hang the game */ }
        }, VOICE.TIMEOUT_MS);
        Promise.resolve(speechImpl.speak(text, {
          language: picked.language,
          ...(picked.voice ? { voice: picked.voice } : {}),
          rate: (Platform.OS === 'ios' ? 0.5 : 1) * (soft ? RATE * 0.9 : RATE), // iOS normal speed is 0.5, Android 1.0
          pitch: PITCH,
          volume: soft ? VOICE.SOFT_VOLUME : 1,
        })).then((result) => {
          id = result;
          idKnown = true;
          if (done) { speechImpl.stop?.()?.catch?.(() => {}); return; } // stopped while queueing
          if (early.size && (id == null || early.has(id))) finish(id == null ? early.values().next().value : early.get(id));
        }).catch(() => finish(false));
      });
    } catch {
      return false;
    }
  };

  const speakLine = async (...args) => { await speakPrompt(...args); };
  return { speakLine, speakPrompt, stopSpeaking, hasVoice };
}

const doctorVoice = createDoctorVoice();
export const { speakLine, stopSpeaking, hasVoice } = doctorVoice;
export default doctorVoice;
