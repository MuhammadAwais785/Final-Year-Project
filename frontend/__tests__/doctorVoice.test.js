import { Platform } from 'react-native';
import { createDoctorVoice } from '../src/modules/m02_avatar/doctorVoice';
import { VOICE } from '../src/utils/constants';

// A fake of the speech library: events are emitted by the test (no native code, FR-5).
function fakeSpeech({ voices = { en: [{ language: 'en-US' }], ur: [{ language: 'ur-PK' }] }, ...rest } = {}) {
  const speakResult = 'speakResult' in rest ? rest.speakResult : 'u1';
  const handlers = { finish: [], stopped: [], error: [] };
  const sub = (list) => (fn) => { list.push(fn); return { remove: jest.fn(() => { list.splice(list.indexOf(fn), 1); }) }; };
  return {
    handlers,
    emit: (kind, id) => [...handlers[kind]].forEach((fn) => fn({ id })),
    getAvailableVoices: jest.fn(async (lang) => voices[lang] ?? []),
    speak: jest.fn(async () => speakResult),
    stop: jest.fn(async () => {}),
    onFinish: sub(handlers.finish),
    onStopped: sub(handlers.stopped),
    onError: sub(handlers.error),
  };
}

const flush = () => jest.advanceTimersByTimeAsync(0);
const settled = (p) => { const s = { done: false }; p.then(() => { s.done = true; }); return s; };

beforeEach(() => jest.useFakeTimers());
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });

describe('doctorVoice (FR-5, SI-3, R-07)', () => {
  // Rates below are Android values (1.0 = normal); the iOS test switches the platform itself.
  const startOS = Platform.OS;
  beforeAll(() => { Platform.OS = 'android'; });
  afterAll(() => { Platform.OS = startOS; });

  test('speaks with the child language locale, gentle rate and pitch', async () => {
    const speech = fakeSpeech();
    const voice = createDoctorVoice(speech);
    const p = voice.speakLine('Hello', 'ur');
    await flush();
    expect(speech.speak).toHaveBeenCalledWith('Hello', expect.objectContaining({ language: 'ur-PK', rate: VOICE.BY_LANGUAGE.ur.RATE, pitch: 1 }));
    speech.emit('finish', 'u1');
    await p;
  });

  test('uses the locale the device offers, and a soft line is quieter', async () => {
    const speech = fakeSpeech({ voices: { en: [{ language: 'en_GB' }] } });
    const voice = createDoctorVoice(speech);
    const p = voice.speakLine('Breathe in', 'en', { soft: true });
    await flush();
    expect(speech.speak.mock.calls[0][1]).toEqual(expect.objectContaining({ language: 'en_GB', volume: VOICE.SOFT_VOLUME }));
    speech.emit('finish', 'u1');
    await p;
  });

  test('Urdu is not pitch shifted; English keeps its settings; soft lines are slower and quieter', async () => {
    const speech = fakeSpeech();
    const voice = createDoctorVoice(speech);
    expect(VOICE.BY_LANGUAGE.ur.PITCH).toBe(1);
    let p = voice.speakLine('a', 'en');
    await flush();
    expect(speech.speak.mock.calls[0][1]).toEqual(expect.objectContaining({ rate: VOICE.BY_LANGUAGE.en.RATE, pitch: VOICE.BY_LANGUAGE.en.PITCH, volume: 1 }));
    speech.emit('finish', 'u1');
    await p;
    p = voice.speakLine('b', 'ur', { soft: true });
    await flush();
    expect(speech.speak.mock.calls[1][1]).toEqual(expect.objectContaining({ rate: VOICE.BY_LANGUAGE.ur.RATE * 0.9, pitch: 1, volume: VOICE.SOFT_VOLUME }));
    speech.emit('finish', 'u1');
    await p;
  });

  test('halves the rate on iOS, where normal speed is 0.5', async () => {
    const os = Platform.OS;
    Platform.OS = 'ios';
    try {
      const speech = fakeSpeech();
      const p = createDoctorVoice(speech).speakLine('Hello', 'en');
      await flush();
      expect(speech.speak.mock.calls[0][1].rate).toBeCloseTo(VOICE.BY_LANGUAGE.en.RATE * 0.5);
      speech.emit('finish', 'u1');
      await p;
    } finally {
      Platform.OS = os;
    }
  });

  test('picks the best voice: offline, then Enhanced, then the preferred locale', async () => {
    const v = (identifier, language, quality = 'Default') => ({ identifier, name: identifier, language, quality });
    const pick = async (list) => {
      const speech = fakeSpeech({ voices: { ur: list } });
      const p = createDoctorVoice(speech).speakLine('x', 'ur');
      await flush();
      speech.emit('finish', 'u1');
      await p;
      return speech.speak.mock.calls[0][1];
    };
    expect(await pick([v('a-local', 'ur-PK'), v('b-local', 'ur-IN', 'Enhanced')])).toEqual(expect.objectContaining({ voice: 'b-local', language: 'ur-IN' }));
    expect(await pick([v('a-network', 'ur-PK'), v('b-local', 'ur-IN')])).toEqual(expect.objectContaining({ voice: 'b-local' }));
    expect(await pick([v('a-network', 'ur-PK', 'Enhanced'), v('b-local', 'ur-IN')])).toEqual(expect.objectContaining({ voice: 'b-local' }));
    expect(await pick([v('a-local', 'ur-IN'), v('b-local', 'ur-PK')])).toEqual(expect.objectContaining({ voice: 'b-local', language: 'ur-PK' }));
    expect(await pick([v('a-local', 'ur-IN'), v('b-local', 'ur-AE')])).toEqual(expect.objectContaining({ voice: 'a-local' }));
  });

  test.each(['en-us-network', undefined])('keeps names out of network or unspecified voices (%s)', async (identifier) => {
    const speech = fakeSpeech({ voices: { en: [{ language: 'en-US', identifier }] } });
    const voice = createDoctorVoice(speech);
    await expect(voice.speakPrompt('Good morning, Ali!', 'en', { personalized: true })).resolves.toBe(false);
    expect(speech.speak).not.toHaveBeenCalled();
  });

  test('sends no voice option when the chosen voice has no identifier (language only)', async () => {
    const speech = fakeSpeech();
    const p = createDoctorVoice(speech).speakLine('x', 'en');
    await flush();
    expect(speech.speak.mock.calls[0][1]).not.toHaveProperty('voice');
    expect(speech.speak.mock.calls[0][1].language).toBe('en-US');
    speech.emit('finish', 'u1');
    await p;
  });

  test('resolves on finish, stopped and error for its own utterance only', async () => {
    for (const kind of ['finish', 'stopped', 'error']) {
      const speech = fakeSpeech();
      const s = settled(createDoctorVoice(speech).speakLine('Hi', 'en'));
      await flush();
      speech.emit(kind, 'other');
      await flush();
      expect(s.done).toBe(false);
      speech.emit(kind, 'u1');
      await flush();
      expect(s.done).toBe(true);
      expect(speech.handlers[kind]).toHaveLength(0); // listeners removed
    }
  });

  test('resolves on the safety timeout when no event ever comes, and stops the speech', async () => {
    const speech = fakeSpeech();
    const s = settled(createDoctorVoice(speech).speakLine('Hi', 'en'));
    await flush();
    expect(s.done).toBe(false);
    await jest.advanceTimersByTimeAsync(VOICE.TIMEOUT_MS);
    expect(s.done).toBe(true);
    expect(speech.stop).toHaveBeenCalled();
  });

  test('never rejects: speak errors, voice lookup errors, empty text', async () => {
    const bad = fakeSpeech();
    bad.speak = jest.fn(async () => { throw new Error('boom'); });
    await expect(createDoctorVoice(bad).speakLine('Hi', 'en')).resolves.toBeUndefined();

    const noLookup = fakeSpeech();
    noLookup.getAvailableVoices = jest.fn(async () => { throw new Error('no tts'); });
    await expect(createDoctorVoice(noLookup).speakLine('Hi', 'ur')).resolves.toBeUndefined();

    const speech = fakeSpeech();
    await expect(createDoctorVoice(speech).speakLine('', 'en')).resolves.toBeUndefined();
    expect(speech.speak).not.toHaveBeenCalled();

    const noStop = fakeSpeech();
    noStop.stop = jest.fn(async () => { throw new Error('x'); });
    await expect(createDoctorVoice(noStop).stopSpeaking()).resolves.toBeUndefined();
  });

  test('stays silent and resolves when the language has no voice (R-07)', async () => {
    const speech = fakeSpeech({ voices: { en: [{ language: 'en-US' }] } });
    const voice = createDoctorVoice(speech);
    await expect(voice.speakLine('ہیلو', 'ur')).resolves.toBeUndefined();
    expect(speech.speak).not.toHaveBeenCalled();
    expect(await voice.hasVoice('ur')).toBe(false);
    expect(await voice.hasVoice('en')).toBe(true);
  });

  test('hasVoice is cached per language', async () => {
    const speech = fakeSpeech();
    const voice = createDoctorVoice(speech);
    expect(await voice.hasVoice('ur')).toBe(true);
    expect(await voice.hasVoice('ur')).toBe(true);
    expect(speech.getAvailableVoices).toHaveBeenCalledTimes(1);
    await voice.hasVoice('en');
    expect(speech.getAvailableVoices).toHaveBeenCalledTimes(2);
  });

  test('a failed voice check is not cached', async () => {
    const speech = fakeSpeech();
    speech.getAvailableVoices = jest.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue([{ language: 'en-US' }]);
    const voice = createDoctorVoice(speech);
    expect(await voice.hasVoice('en')).toBe(false);
    expect(await voice.hasVoice('en')).toBe(true);
  });

  test('stopSpeaking stops the engine and settles the line that is speaking', async () => {
    const speech = fakeSpeech();
    const voice = createDoctorVoice(speech);
    const s = settled(voice.speakLine('Hi', 'en'));
    await flush();
    await voice.stopSpeaking();
    await flush();
    expect(speech.stop).toHaveBeenCalled();
    expect(s.done).toBe(true);
  });

  test('a stop during queueing also stops the late utterance', async () => {
    const speech = fakeSpeech();
    let release;
    speech.speak = jest.fn(() => new Promise((r) => { release = () => r('u1'); }));
    const voice = createDoctorVoice(speech);
    const s = settled(voice.speakLine('Hi', 'en'));
    await flush();
    await voice.stopSpeaking();
    await flush();
    expect(s.done).toBe(true);
    const stops = speech.stop.mock.calls.length;
    release();
    await flush();
    expect(speech.stop.mock.calls.length).toBe(stops + 1);
  });

  test('a new line stops the one still speaking', async () => {
    const speech = fakeSpeech();
    const voice = createDoctorVoice(speech);
    const first = settled(voice.speakLine('One', 'en'));
    await flush();
    voice.speakLine('Two', 'en');
    await flush();
    expect(first.done).toBe(true);
    expect(speech.speak).toHaveBeenCalledTimes(2);
  });

  test('works when the library gives no utterance id', async () => {
    const speech = fakeSpeech({ speakResult: undefined });
    const s = settled(createDoctorVoice(speech).speakLine('Hi', 'en'));
    await flush();
    speech.emit('finish', 'anything');
    await flush();
    expect(s.done).toBe(true);
  });

  test('an event that arrives before the id is known still ends the line', async () => {
    const speech = fakeSpeech();
    speech.speak = jest.fn(async () => { speech.emit('finish', 'u1'); return 'u1'; });
    await expect(createDoctorVoice(speech).speakLine('Hi', 'en')).resolves.toBeUndefined();
  });
});
