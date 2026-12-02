import Speech from '@mhpdev/react-native-speech';
import { LANGUAGES, VOICE } from '../../utils/constants';

// Preferred locale per child language; any voice with the same language prefix is accepted.
const PREFERRED = { [LANGUAGES.URDU]: 'ur-PK', [LANGUAGES.ENGLISH]: 'en-US' };
const norm = (tag) => String(tag ?? '').replace('_', '-').toLowerCase();

/**
 * Doctor voice (FR-5, SI-3, R-07): text-to-speech only. Nothing is recorded or stored (BR-20).
 * Every method is safe to call at any time and never rejects: if there is no voice the line is
 * simply not spoken and the screen stays text-only. `speechImpl` is injectable for tests.
 */
export function createDoctorVoice(speechImpl = Speech) {
  const locales = new Map(); // language -> locale string, or null when no voice (cached after a successful check)
  const active = new Set(); // finish callbacks of lines still speaking

  const localeFor = async (language) => {
    const lang = language === LANGUAGES.URDU ? LANGUAGES.URDU : LANGUAGES.ENGLISH;
    if (locales.has(lang)) return locales.get(lang);
    try {
      const voices = await speechImpl.getAvailableVoices(lang);
      const matches = (Array.isArray(voices) ? voices : []).filter((v) => norm(v?.language).split('-')[0] === lang);
      const preferred = matches.find((v) => norm(v.language) === norm(PREFERRED[lang]));
      const locale = (preferred ?? matches[0])?.language ?? null;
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
    try { await speechImpl.stop(); } catch { /* nothing to stop */ }
    pending.forEach((finish) => finish());
  };

  /**
   * Speaks one line in the child's language. Resolves when it finishes, is stopped, fails,
   * has no voice, or after VOICE.TIMEOUT_MS. `soft` is quieter and slower (calm breathing, BR-30).
   */
  const speakLine = async (text, language, { soft = false } = {}) => {
    try {
      if (!text) return;
      const locale = await localeFor(language);
      if (!locale) return;
      if (active.size) await stopSpeaking(); // one line at a time
      await new Promise((resolve) => {
        let id = null;
        let idKnown = false;
        let done = false;
        const early = new Set(); // events that arrived before speak() gave us the id
        const subs = [];
        let timer;
        const finish = () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          subs.forEach((s) => { try { s?.remove?.(); } catch { /* already removed */ } });
          active.delete(finish);
          resolve();
        };
        const onEvent = (e) => {
          if (!idKnown) early.add(e?.id);
          else if (id == null || e?.id === id) finish();
        };
        active.add(finish);
        try {
          subs.push(speechImpl.onFinish(onEvent), speechImpl.onStopped(onEvent), speechImpl.onError(onEvent));
        } catch { /* events unavailable: the timeout covers it */ }
        timer = setTimeout(() => {
          finish();
          try { speechImpl.stop?.()?.catch?.(() => {}); } catch { /* a failing stop must not hang the game */ }
        }, VOICE.TIMEOUT_MS);
        Promise.resolve(speechImpl.speak(text, {
          language: locale,
          rate: soft ? VOICE.RATE * 0.9 : VOICE.RATE,
          pitch: VOICE.PITCH,
          volume: soft ? VOICE.SOFT_VOLUME : 1,
        })).then((result) => {
          id = result;
          idKnown = true;
          if (done) { speechImpl.stop?.()?.catch?.(() => {}); return; } // stopped while queueing
          if (early.size && (id == null || early.has(id))) finish();
        }).catch(finish);
      });
    } catch {
      // never reject: speech is an extra, the text is always shown (SI-3)
    }
  };

  return { speakLine, stopSpeaking, hasVoice };
}

const doctorVoice = createDoctorVoice();
export const { speakLine, stopSpeaking, hasVoice } = doctorVoice;
export default doctorVoice;
