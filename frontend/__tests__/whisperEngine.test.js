/**
 * M04 — Speech AI: Whisper recogniser unit tests (Phase 2 readiness)
 *
 * Verifies the Whisper wrapper contract with a mocked native whisper.rn context:
 *   - use the profile language without giving Whisper the answer
 *   - status rules include a scored partial and an unscored inconclusive answer
 *   - Sound Imitation level thresholds via recognize({ ..., level })
 *   - cancel() stops capture immediately and resolves as no_response
 *   - missing permission, recording and model failures have no score or attempt
 */

const fs = require('fs');
const path = require('path');
const { SOUND_IMITATION } = require('../src/modules/m03_games/soundContent');
const { imitationPassThreshold, scoreImitation } = require('../src/modules/m04_speech_ai/ClarityScorer');

jest.mock('../src/utils/permissions', () => ({
  requestMicrophone: jest.fn().mockResolvedValue('granted'),
}));

jest.mock('../src/utils/constants', () => ({
  GAME: { LISTEN_MS: 6000 },
  SPEECH: { CONFIDENCE_MIN: 0.6, SCORE_PASS: 60 },
  SPEECH_AUDIO: jest.requireActual('../src/utils/constants').SPEECH_AUDIO,
  LEVELS: [1, 2, 3],
}));

const {
  createWhisperRecognizer,
  createLanguageContexts,
  createLazyWhisperContext,
} = require('../src/modules/m04_speech_ai/whisperEngine');
const { evaluateTranscript } = require('../src/modules/m04_speech_ai/speechResult');
const { SPEECH_AUDIO } = require('../src/utils/constants');
const { runWhisperSmokeCheck } = require('../test-utils/whisperSmokeTest');

describe('evaluateTranscript', () => {
  test('voice energy alone cannot identify the target sound', () => {
    const res = evaluateTranscript({ heard: '', acceptedAnswers: ['aa'], level: 1, audioStats: { durationMs: 900, avgRms: 0.2 } });
    expect(res).toMatchObject({ status: 'inconclusive', score: null, heard: null });
  });

  test('empty transcript returns no_response', () => {
    expect(evaluateTranscript({ heard: '  ', acceptedAnswers: ['apple'] }).status).toBe('no_response');
  });

  test('low confidence returns inconclusive (BR-22)', () => {
    expect(evaluateTranscript({ heard: 'apple', confidence: 0.4, acceptedAnswers: ['apple'] }))
      .toMatchObject({ status: 'inconclusive', score: null });
    expect(evaluateTranscript({ heard: 'banana', confidence: 0.9, acceptedAnswers: ['apple'] }))
      .toMatchObject({ status: 'incorrect', score: 0 });
  });

  test('exact English and Urdu words return recognized', () => {
    expect(evaluateTranscript({ heard: 'apple', confidence: 0.9, acceptedAnswers: ['apple'] }).status).toBe('recognized');
    expect(evaluateTranscript({ heard: 'سیب', confidence: 0.9, acceptedAnswers: ['سیب'] }).status).toBe('recognized');
  });

  test('uses the imitation policy when a sound level is provided', () => {
    const level1 = evaluateTranscript({ heard: 'aaa', confidence: 0.9, acceptedAnswers: ['aa', 'ah'], level: 1 });
    expect(level1.status).toBe('recognized');
    expect(level1.score).toBeGreaterThanOrEqual(imitationPassThreshold(1));

    const level3Wrong = evaluateTranscript({ heard: 'bat', confidence: 0.9, acceptedAnswers: ['cat'], level: 3 });
    expect(level3Wrong.status).toBe('incorrect');
  });
});

/* global Buffer */
/** Loud 16 kHz PCM as base64 chunks (what the recorder streams). */
function toneB64(ms, amp) {
  const n = Math.round(ms * 16);
  const buf = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(amp * 32767) * (i % 2 ? -1 : 1), i * 2);
  return buf.toString('base64');
}

/** Fake recorder: emits `ms` of audio at `amp` as soon as it starts. */
function fakeStream({ ms = 1000, amp = 0.2 } = {}) {
  return {
    start: jest.fn((onChunk) => { onChunk(toneB64(ms, amp)); }),
    stop: jest.fn(async () => {}),
  };
}

/** Fake Whisper context: transcribeData resolves `text`, or stays pending when `hang`. */
function fakeContext({ text = 'apple', hang = false } = {}) {
  const stop = jest.fn(async () => {});
  const transcribeData = jest.fn(() => ({
    stop,
    promise: hang ? new Promise(() => {}) : Promise.resolve({ result: text }),
  }));
  return { ctx: { transcribeData }, transcribeData, stop };
}

function build({ stream = fakeStream(), context = fakeContext(), mic = 'granted' } = {}) {
  const recognizer = createWhisperRecognizer({
    getContext: async () => context.ctx,
    audioStream: stream,
    checkMicrophone: async () => mic,
    setTimeout: (fn) => setTimeout(fn, 0), // do not wait the real 6 s
  });
  return { recognizer, stream, context };
}

const flush = () => new Promise((r) => setTimeout(r, 20));

function deferred() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

test('estimate the last voiced frame before trailing silence, recorder stop and inference', async () => {
  const onSpeechEnd = jest.fn();
  let time = 3000;
  const recognizer = createWhisperRecognizer({
    clock: () => time,
    getContext: async () => fakeContext().ctx,
    checkMicrophone: async () => 'granted',
    audioStream: {
      start: (push) => {
        push(toneB64(200, 0));
        push(toneB64(500, 0.2));
        push(toneB64(860, 0));
      },
      stop: () => { time += 350; },
    },
  });
  const result = await recognizer.recognize({ acceptedAnswers: ['apple'], onSpeechEnd });
  expect(result.status).toBe('recognized');
  expect(onSpeechEnd).toHaveBeenCalledWith(2140);
  onSpeechEnd.mockClear();
  const quiet = build({ stream: fakeStream({ amp: 0 }) });
  await quiet.recognizer.recognize({ onSpeechEnd });
  expect(onSpeechEnd).not.toHaveBeenCalled();
});

describe('speech recovery before scoring', () => {
  test.each(['phoneBlocked', 'consentNeeded', 'readFailed'])('checks access again after %s', async (error) => {
    const checkMicrophone = jest.fn().mockResolvedValueOnce(error).mockResolvedValue('granted');
    const getContext = jest.fn(async () => fakeContext().ctx);
    const audioStream = fakeStream();
    const recognizer = createWhisperRecognizer({ checkMicrophone, getContext, audioStream });
    const prompt = { childId: 'kid-1', acceptedAnswers: ['apple'], listenMs: 1 };
    expect(await recognizer.recognize(prompt)).toMatchObject({ error, score: null, heard: null });
    expect(getContext).not.toHaveBeenCalled();
    expect(audioStream.start).not.toHaveBeenCalled();
    expect(await recognizer.recognize(prompt)).toMatchObject({ status: 'recognized' });
    expect(checkMicrophone.mock.calls).toEqual([['kid-1'], ['kid-1']]);
  });

  test('missing or incomplete frames and recorder failures are different from recorded silence', async () => {
    for (const stream of [
      fakeStream({ ms: 0 }), fakeStream({ ms: 1 }),
      { ...fakeStream(), start: async () => { throw new Error('busy'); } },
      { ...fakeStream(), stop: async () => { throw new Error('recorder failed'); } },
    ]) {
      const { recognizer, context } = build({ stream });
      expect(await recognizer.recognize()).toMatchObject({ error: 'microphone', score: null });
      expect(context.transcribeData).not.toHaveBeenCalled();
      expect(recognizer.bufferedChunks()).toBe(0);
    }
    const silent = build({ stream: fakeStream({ amp: 0 }) });
    const result = await silent.recognizer.recognize();
    expect(result.status).toBe('no_response');
    expect(result).not.toHaveProperty('error');
  });

  describe('stalled native calls', () => {
    beforeEach(() => { jest.useFakeTimers(); });
    afterEach(() => { jest.useRealTimers(); });

    test('a late model load cannot open the mic after the setup deadline', async () => {
      const loading = deferred();
      const audioStream = fakeStream();
      const recognizer = createWhisperRecognizer({
        getContext: () => loading.promise, audioStream, checkMicrophone: async () => 'granted',
      });
      const pending = recognizer.recognize();
      await jest.advanceTimersByTimeAsync(SPEECH_AUDIO.SETUP_TIMEOUT_MS);
      expect(await pending).toMatchObject({ error: 'engine', score: null });
      loading.resolve(fakeContext().ctx);
      await jest.advanceTimersByTimeAsync(1);
      expect(audioStream.start).not.toHaveBeenCalled();
    });

    test('a mic that never opens is released and cannot submit a late recording', async () => {
      const opening = deferred();
      const audioStream = fakeStream();
      audioStream.start.mockImplementationOnce(() => opening.promise);
      const context = fakeContext();
      const recognizer = createWhisperRecognizer({
        getContext: async () => context.ctx, audioStream, checkMicrophone: async () => 'granted',
      });
      const pending = recognizer.recognize({ listenMs: 20 });
      await jest.advanceTimersByTimeAsync(20 + SPEECH_AUDIO.MIC_GRACE_MS);
      expect(await pending).toMatchObject({ error: 'microphone', score: null });
      expect(audioStream.stop).toHaveBeenCalledWith(audioStream.start.mock.calls[0][0]);
      opening.resolve();
      await jest.advanceTimersByTimeAsync(1);
      expect(context.transcribeData).not.toHaveBeenCalled();
    });

    test('stops a timed-out job and waits for the model before accepting a fresh answer', async () => {
      const late = deferred();
      const context = fakeContext();
      const stop = jest.fn();
      context.transcribeData.mockReturnValueOnce({ promise: late.promise, stop });
      const audioStream = fakeStream();
      const recognizer = createWhisperRecognizer({
        getContext: async () => context.ctx, audioStream, checkMicrophone: async () => 'granted',
      });
      const prompt = { acceptedAnswers: ['apple'], listenMs: 20 };
      const pending = recognizer.recognize(prompt);
      await jest.advanceTimersByTimeAsync(20 + SPEECH_AUDIO.TRANSCRIBE_TIMEOUT_MS);
      expect(await pending).toMatchObject({ error: 'engine', score: null });
      expect(stop).toHaveBeenCalledTimes(1);
      const busy = recognizer.recognize(prompt);
      await jest.advanceTimersByTimeAsync(SPEECH_AUDIO.JOB_WAIT_MS);
      expect(await busy).toMatchObject({ error: 'engine', score: null });
      expect(audioStream.start).toHaveBeenCalledTimes(1);
      const retry = recognizer.recognize(prompt);
      late.resolve({ result: 'cat' });
      await jest.advanceTimersByTimeAsync(20);
      expect(await retry).toMatchObject({ status: 'recognized', heard: 'apple' });
      expect(jest.getTimerCount()).toBe(0);
    });
  });
});

describe('createWhisperRecognizer', () => {
  test('screening measures onset in frames and signals the actual recording window', async () => {
    const phases = [];
    const { recognizer } = build({ stream: {
      start(chunk) { chunk(toneB64(420, 0)); chunk(toneB64(500, 0.3)); },
      stop() {},
    } });
    const result = await recognizer.recognize({ screening: true, acceptedAnswers: ['apple'], onPhase: (p) => phases.push(p) });
    expect(result).toMatchObject({ status: 'recognized', responseMs: 420 });
    expect(phases).toEqual(['listening', 'processing']);
    expect(recognizer.bufferedChunks()).toBe(0);
  });

  test('Urdu screening keeps the profile language even on single sounds', async () => {
    const { recognizer, context } = build({ context: fakeContext({ text: 'ما' }) });
    await recognizer.recognize({ screening: true, language: 'ur', level: 1, acceptedAnswers: ['ما', 'ma'] });
    const options = context.transcribeData.mock.calls[0][1];
    expect(options.language).toBe('ur');
    expect(options).not.toHaveProperty('prompt');
  });

  test('a blank sound transcript cannot pass by energy or be primed with the expected sound in screening', async () => {
    const { recognizer, context } = build({ context: fakeContext({ text: '' }) });
    const result = await recognizer.recognize({ screening: true, level: 1, acceptedAnswers: ['aa'] });
    expect(result.status).toBe('inconclusive');
    expect(context.transcribeData.mock.calls[0][1]).not.toHaveProperty('prompt');
  });

  test('no microphone frames is a capture error for screening, separate from silence', async () => {
    const { recognizer } = build({ stream: { start() {}, stop() {} } });
    expect(await recognizer.recognize({ screening: true })).toMatchObject({ error: 'engine' });
    expect(await build({ mic: 'consentNeeded' }).recognizer.recognize({ screening: true }))
      .toMatchObject({ error: 'consentNeeded' });
  });
  test('forces language, never tells the model the answer, never saves audio', async () => {
    const { recognizer, context } = build({ context: fakeContext({ text: 'بلی۔' }) });
    const res = await recognizer.recognize({ acceptedAnswers: ['بلی', 'بلّی'], language: 'ur', listenMs: 2000 });
    expect(context.transcribeData).toHaveBeenCalledTimes(1);
    const [data, opts] = context.transcribeData.mock.calls[0];
    expect(data).toBeInstanceOf(ArrayBuffer);
    expect(opts).toEqual(expect.objectContaining({ language: 'ur', maxThreads: 4, temperatureInc: 0 }));
    expect(opts).not.toHaveProperty('prompt'); // a prompt makes a near miss pass
    expect(opts).not.toHaveProperty('audioCtx'); // whisper.rn 0.7.4 ignores it for Whisper
    expect(res).toEqual(expect.objectContaining({ status: 'recognized', heard: 'بلی', score: 100 }));
  });

  test('Urdu words get no prompt; Roman spelling heard still scores', async () => {
    const { recognizer, context } = build({ context: fakeContext({ text: 'Nila.' }) });
    const res = await recognizer.recognize({ acceptedAnswers: ['نیلا', 'neela', 'nila'], language: 'ur' });
    expect(context.transcribeData.mock.calls[0][1]).not.toHaveProperty('prompt');
    expect(res.status).toBe('recognized');
  });

  test.each([
    ['ur', 1, 'ما', ['ما', 'ma']], ['ur', 2, 'ماما', ['ما ما', 'mama']],
    ['en', 1, 'ma', ['ma']], ['en', 2, 'mama', ['ma ma']],
  ])('%s level %i decodes without an answer prompt', async (language, level, text, acceptedAnswers) => {
    const { recognizer, context } = build({ context: fakeContext({ text }) });
    const result = await recognizer.recognize({ acceptedAnswers, language, level });
    const options = context.transcribeData.mock.calls[0][1];
    expect(options.language).toBe(language);
    expect(options).not.toHaveProperty('prompt');
    expect(result.status).toBe('recognized');
  });

  test('an inconsistent language cannot load a different model or open the mic', async () => {
    const getContext = jest.fn();
    const checkMicrophone = jest.fn();
    const recognizer = createWhisperRecognizer({ getContext, checkMicrophone });
    await expect(recognizer.recognize({ language: 'ur', policy: { language: 'en' } }))
      .resolves.toMatchObject({ error: 'engine', score: null });
    expect(checkMicrophone).not.toHaveBeenCalled();
    expect(getContext).not.toHaveBeenCalled();
  });

  test('English word recognized; punctuation and case ignored', async () => {
    const { recognizer } = build({ context: fakeContext({ text: ' Apple. ' }) });
    const res = await recognizer.recognize({ acceptedAnswers: ['apple'], language: 'en' });
    expect(res.status).toBe('recognized');
  });

  test('Urdu spelling variant کیلہ matches کیلا', async () => {
    const { recognizer } = build({ context: fakeContext({ text: 'کیلہ ہے۔' }) });
    const res = await recognizer.recognize({ acceptedAnswers: ['کیلا'], language: 'ur' });
    expect(res.status).toBe('recognized');
  });

  test('silence resolves no_response without transcribing', async () => {
    const { recognizer, context } = build({ stream: fakeStream({ amp: 0 }) });
    const res = await recognizer.recognize({ acceptedAnswers: ['apple'], language: 'en' });
    expect(res).toMatchObject({ status: 'no_response', score: null });
    expect(context.transcribeData).not.toHaveBeenCalled();
  });

  test('wrong word is incorrect', async () => {
    const { recognizer } = build({ context: fakeContext({ text: 'banana' }) });
    const res = await recognizer.recognize({ acceptedAnswers: ['apple'], language: 'en' });
    expect(res.status).toBe('incorrect');
    expect(res.heard).toBe('banana');
  });

  test('noise tokens over real voiced audio are inconclusive', async () => {
    const { recognizer } = build({ context: fakeContext({ text: '[BLANK_AUDIO]' }) });
    const res = await recognizer.recognize({ acceptedAnswers: ['apple'], language: 'en' });
    expect(res.status).toBe('inconclusive');
  });

  test('a word from a tiny blip of sound has low confidence (inconclusive)', async () => {
    const { recognizer } = build({ stream: fakeStream({ ms: 160, amp: 0.2 }), context: fakeContext({ text: 'apple' }) });
    const res = await recognizer.recognize({ acceptedAnswers: ['apple'], language: 'en' });
    expect(res.status).toBe('inconclusive');
    expect(res.confidence).toBeLessThan(0.6);
  });

  test('level thresholds apply when level is given', async () => {
    const l1 = build({ context: fakeContext({ text: 'aaa' }) });
    expect((await l1.recognizer.recognize({ acceptedAnswers: ['aa'], language: 'en', level: 1 })).status).toBe('recognized');
    const l3 = build({ context: fakeContext({ text: 'bat' }) });
    expect((await l3.recognizer.recognize({ acceptedAnswers: ['cat'], language: 'en', level: 3 })).status).toBe('incorrect');
  });

  test.each([1, 2, 3, undefined])('voiced audio with no words is unscored at level %p', async (level) => {
    const { recognizer } = build({ stream: fakeStream({ ms: 800, amp: 0.3 }), context: fakeContext({ text: '' }) });
    const result = await recognizer.recognize({ acceptedAnswers: ['آ'], language: 'ur', level });
    expect(result).toMatchObject({ status: 'inconclusive', score: null, heard: null });
    expect(result).not.toHaveProperty('error');
  });

  test('cancel() mid-record stops the stream and resolves no_response', async () => {
    const stream = fakeStream();
    const recognizer = createWhisperRecognizer({
      getContext: async () => fakeContext().ctx,
      audioStream: stream,
      checkMicrophone: async () => 'granted',
      setTimeout: () => 0, // the listen timer never fires
      clearTimeout: () => {},
    });
    const promise = recognizer.recognize({ acceptedAnswers: ['cat'], language: 'en', listenMs: 5000 });
    await flush();
    recognizer.cancel();
    expect((await promise).status).toBe('no_response');
    expect(stream.stop).toHaveBeenCalledTimes(1);
  });

  test('cancel() mid-transcribe aborts the job and resolves no_response', async () => {
    const context = fakeContext({ hang: true });
    const { recognizer } = build({ context });
    const promise = recognizer.recognize({ acceptedAnswers: ['cat'], language: 'en' });
    await flush();
    expect(context.transcribeData).toHaveBeenCalled();
    recognizer.cancel();
    expect((await promise).status).toBe('no_response');
    expect(context.stop).toHaveBeenCalled();
  });

  test('a second recognize() cancels the first', async () => {
    const context = fakeContext({ hang: true });
    const { recognizer } = build({ context });
    const first = recognizer.recognize({ acceptedAnswers: ['cat'], language: 'en' });
    await flush();
    const second = recognizer.recognize({ acceptedAnswers: ['dog'], language: 'en' });
    expect((await first).status).toBe('no_response');
    recognizer.cancel();
    expect((await second).status).toBe('no_response');
  });

  test('cancel() with nothing running is harmless, and a result is delivered once', async () => {
    const { recognizer, context } = build();
    recognizer.cancel();
    const res = await recognizer.recognize({ acceptedAnswers: ['apple'], language: 'en' });
    recognizer.cancel();
    expect(res.status).toBe('recognized');
    expect(context.stop).not.toHaveBeenCalled();
  });

  test('cancel() while the recorder is still starting stops it once it is up (fix 2)', async () => {
    const started = deferred();
    const events = [];
    const stream = {
      start: jest.fn(() => started.promise.then(() => { events.push('start'); })),
      stop: jest.fn(() => { events.push('stop'); }),
    };
    const recognizer = createWhisperRecognizer({
      getContext: async () => fakeContext().ctx,
      audioStream: stream,
      checkMicrophone: async () => 'granted',
      setTimeout: () => 0,
      clearTimeout: () => {},
    });
    const promise = recognizer.recognize({ acceptedAnswers: ['cat'], language: 'en', listenMs: 5000 });
    await flush();
    recognizer.cancel();
    expect((await promise).status).toBe('no_response');
    started.resolve();
    await flush();
    expect(stream.stop).toHaveBeenCalled();
    expect(events[events.length - 1]).toBe('stop');
    expect(events).toContain('start');
  });

  test('recording ends at end-of-speech (tone, then 1 s quiet) even when the listen cap never fires', async () => {
    const stream = {
      start: jest.fn((onChunk) => { onChunk(toneB64(1000, 0.2)); onChunk(toneB64(1000, 0)); }),
      stop: jest.fn(async () => {}),
    };
    const context = fakeContext({ text: 'apple' });
    const recognizer = createWhisperRecognizer({
      getContext: async () => context.ctx,
      audioStream: stream,
      checkMicrophone: async () => 'granted',
      setTimeout: () => 0, // the listen cap never fires
      clearTimeout: () => {},
    });
    const res = await recognizer.recognize({ acceptedAnswers: ['apple'], language: 'en', listenMs: 5000 });
    expect(res.status).toBe('recognized');
    expect(stream.stop).toHaveBeenCalledTimes(1);
  });

  test('chunks arriving after the call ended are ignored (BR-20)', async () => {
    let lateChunk;
    const stream = {
      start: jest.fn((onChunk) => { onChunk(toneB64(1000, 0.2)); lateChunk = onChunk; }),
      stop: jest.fn(async () => {}),
    };
    const { recognizer, context } = build({ stream });
    await recognizer.recognize({ acceptedAnswers: ['apple'], language: 'en' });
    expect(() => lateChunk(toneB64(500, 0.2))).not.toThrow();
    expect(context.transcribeData).toHaveBeenCalledTimes(1);
  });

  test('mic denied resolves inconclusive (not the child\'s miss) and never records', async () => {
    const { recognizer, stream, context } = build({ mic: 'denied' });
    const res = await recognizer.recognize({ acceptedAnswers: ['cat'], language: 'en' });
    expect(res.status).toBe('inconclusive');
    expect(stream.start).not.toHaveBeenCalled();
    expect(context.transcribeData).not.toHaveBeenCalled();
  });

  test('model load failure resolves inconclusive', async () => {
    const recognizer = createWhisperRecognizer({
      getContext: async () => { throw new Error('no model'); },
      audioStream: fakeStream(),
      checkMicrophone: async () => 'granted',
    });
    expect((await recognizer.recognize({ acceptedAnswers: ['cat'], language: 'en' })).status).toBe('inconclusive');
  });

  test('transcription error resolves inconclusive', async () => {
    const ctx = { transcribeData: () => ({ stop: async () => {}, promise: Promise.reject(new Error('x')) }) };
    const recognizer = createWhisperRecognizer({
      getContext: async () => ctx,
      audioStream: fakeStream(),
      checkMicrophone: async () => 'granted',
      setTimeout: (fn) => setTimeout(fn, 0),
    });
    expect((await recognizer.recognize({ acceptedAnswers: ['cat'], language: 'en' })).status).toBe('inconclusive');
  });

  test('the bundled files are exactly the two models, one per language', () => {
    const bundled = fs.readdirSync(path.join(__dirname, '../assets/models')).sort();
    expect(bundled).toEqual(['ggml-tiny-en-q5_1.bin', 'ggml-tiny-ur-q5_1.bin']);
  });

  test.each(['Thank you.', 'شکریہ', 'Thanks for watching!'])('ignores a known Whisper filler %s', (heard) => {
    expect(evaluateTranscript({ heard, acceptedAnswers: ['apple'] }))
      .toMatchObject({ status: 'inconclusive', score: null, heard: null });
  });

  test('createLazyWhisperContext caches initialization and retries after failure', async () => {
    const initWhisper = jest.fn()
      .mockRejectedValueOnce(new Error('load failed'))
      .mockResolvedValueOnce({ transcribeData: jest.fn() });

    const getContext = createLazyWhisperContext({ initWhisper, modelAsset: 'model.bin' });
    await expect(getContext()).rejects.toThrow('load failed');

    const ctx1 = await getContext();
    const ctx2 = await getContext();
    expect(ctx1).toBe(ctx2);
    expect(initWhisper).toHaveBeenCalledTimes(2);
  });

  test('each language loads its own model once, and only when it is needed', async () => {
    const initWhisper = jest.fn(async ({ filePath }) => ({ model: filePath }));
    const getContext = createLanguageContexts({ initWhisper, modelAssets: { en: 'en.bin', ur: 'ur.bin' } });
    expect(initWhisper).not.toHaveBeenCalled();
    expect((await getContext('ur')).model).toBe('ur.bin');
    expect(initWhisper).toHaveBeenCalledTimes(1);
    expect((await getContext('en')).model).toBe('en.bin');
    expect((await getContext('ur')).model).toBe('ur.bin');
    expect(initWhisper).toHaveBeenCalledTimes(2);
  });

  test.each(['en', 'ur'])('recognize() asks for the %s model', async (language) => {
    const getContext = jest.fn(async () => null);
    const recognizer = createWhisperRecognizer({ getContext, audioStream: { start: jest.fn(), stop: jest.fn() }, checkMicrophone: async () => 'granted' });
    await recognizer.recognize({ acceptedAnswers: ['x'], language });
    expect(getContext).toHaveBeenCalledWith(language);
  });

  test.each([1, 2, 3, undefined])('Urdu at level %p always selects the Urdu context', async (level) => {
    const getContext = jest.fn(async () => null);
    const recognizer = createWhisperRecognizer({ getContext, audioStream: { start: jest.fn(), stop: jest.fn() }, checkMicrophone: async () => 'granted' });
    await recognizer.recognize({ acceptedAnswers: ['ما', 'ma'], language: 'ur', level });
    expect(getContext).toHaveBeenCalledWith('ur');
  });

  test('Roman variants remain valid after Urdu transcription', () => {
    SOUND_IMITATION.items.filter((i) => i.level < 3).forEach((i) => {
      expect(i.ur.roman.length).toBeGreaterThan(0);
      const accepted = [...i.ur.accepted, ...i.ur.roman];
      expect(scoreImitation(i.ur.roman[0], accepted, i.level).score).toBeGreaterThanOrEqual(imitationPassThreshold(i.level));
    });
  });

  test('the smoke report never counts device failures as zero scores', async () => {
    const recognizer = { recognize: async () => ({ status: 'inconclusive', error: 'microphone', score: null }) };
    const report = await runWhisperSmokeCheck({ recognizer });
    expect(report.passed).toBe(false);
    for (const row of report.results) expect(row).toMatchObject({ status: 'unavailable', score: null, ok: false });
  });

  test('runWhisperSmokeCheck verifies apple and سیب offline recognition under 3 seconds', async () => {
    let t = 1000;
    const fakeRecognizer = {
      recognize: jest.fn(async ({ language }) => {
        t += 650;
        return {
          heard: language === 'ur' ? 'سیب' : 'apple',
          confidence: 0.9,
          score: 100,
          status: 'recognized',
        };
      }),
    };

    const report = await runWhisperSmokeCheck({ recognizer: fakeRecognizer, now: () => t });
    expect(report.passed).toBe(true);
    expect(report.results).toHaveLength(2);
    expect(report.results.every((r) => r.latencyMs <= 3000)).toBe(true);
  });
});

describe('audit fixes: noise, engine failures, job order, timers, memory', () => {
  const level1 = { acceptedAnswers: ['آ'], language: 'ur', level: 1 };

  test.each(['*cough*', '[BLANK_AUDIO]', '(music)'])('level 1: %s over loud voice is inconclusive, not a pass', async (text) => {
    const { recognizer } = build({ stream: fakeStream({ ms: 900, amp: 0.3 }), context: fakeContext({ text }) });
    expect((await recognizer.recognize(level1)).status).toBe('inconclusive');
  });

  test.each([300, 449, 450, 900])('loud audio alone earns no points at %i ms', async (ms) => {
    const { recognizer } = build({ stream: fakeStream({ ms, amp: 0.3 }), context: fakeContext({ text: '' }) });
    expect(await recognizer.recognize(level1)).toMatchObject({ status: 'inconclusive', score: null });
  });

  test('a engine failure never counts as the child\'s miss', async () => {
    const throwingStream = { start: jest.fn(() => { throw new Error('no mic'); }), stop: jest.fn(async () => {}) };
    const { recognizer } = build({ stream: throwingStream });
    expect((await recognizer.recognize({ acceptedAnswers: ['cat'], language: 'en' })).status).toBe('inconclusive');
    const blocked = build({ mic: 'blocked' });
    expect((await blocked.recognizer.recognize({ acceptedAnswers: ['cat'], language: 'en' })).status).toBe('inconclusive');
  });

  test('a new transcription waits for the cancelled job to finish', async () => {
    const first = deferred();
    const transcribeData = jest.fn()
      .mockReturnValueOnce({ stop: jest.fn(async () => {}), promise: first.promise })
      .mockReturnValue({ stop: jest.fn(async () => {}), promise: Promise.resolve({ result: 'cat' }) });
    const recognizer = createWhisperRecognizer({
      getContext: async () => ({ transcribeData }),
      audioStream: fakeStream(),
      checkMicrophone: async () => 'granted',
      setTimeout: (fn) => setTimeout(fn, 0),
    });
    const a = recognizer.recognize({ acceptedAnswers: ['cat'], language: 'en' });
    await flush();
    recognizer.cancel();
    expect((await a).status).toBe('no_response');
    const b = recognizer.recognize({ acceptedAnswers: ['cat'], language: 'en' });
    await flush();
    expect(transcribeData).toHaveBeenCalledTimes(1); // still waiting for the first job
    first.resolve({ result: '' });
    expect((await b).status).toBe('recognized');
    expect(transcribeData).toHaveBeenCalledTimes(2);
  });

  test('the listen cap starts only after the recorder has started', async () => {
    const started = deferred();
    const timer = jest.fn(() => 0);
    const stream = { start: jest.fn(() => started.promise), stop: jest.fn(async () => {}) };
    const recognizer = createWhisperRecognizer({
      getContext: async () => fakeContext().ctx,
      audioStream: stream,
      checkMicrophone: async () => 'granted',
      setTimeout: timer,
      clearTimeout: () => {},
    });
    const p = recognizer.recognize({ acceptedAnswers: ['cat'], language: 'en', listenMs: 5000 });
    await flush();
    expect(stream.start).toHaveBeenCalled();
    expect(timer).not.toHaveBeenCalled();
    started.resolve();
    await flush();
    expect(timer).toHaveBeenCalledWith(expect.any(Function), 5000);
    recognizer.cancel();
    await p;
  });

  test('recorded chunks are released after a result and after cancel (BR-20)', async () => {
    let sendChunk;
    const stream = { start: jest.fn((cb) => { sendChunk = cb; cb(toneB64(500, 0.2)); }), stop: jest.fn(async () => {}) };
    const hang = fakeContext({ hang: true });
    const { recognizer } = build({ stream, context: hang });
    const p = recognizer.recognize({ acceptedAnswers: ['cat'], language: 'en' });
    await flush();
    sendChunk(toneB64(100, 0.2)); // late chunk while transcribing
    expect(recognizer.bufferedChunks()).toBe(0); // PCM already handed to the model and dropped
    recognizer.cancel();
    expect((await p).status).toBe('no_response');
    expect(recognizer.bufferedChunks()).toBe(0);

    const done = build({ stream: fakeStream() });
    await done.recognizer.recognize({ acceptedAnswers: ['apple'], language: 'en' });
    expect(done.recognizer.bufferedChunks()).toBe(0);

    const midStream = { start: jest.fn((cb) => { cb(toneB64(200, 0.2)); }), stop: jest.fn(async () => {}) };
    const mid = createWhisperRecognizer({
      getContext: async () => fakeContext().ctx, audioStream: midStream, checkMicrophone: async () => 'granted',
      setTimeout: () => 0, clearTimeout: () => {},
    });
    const q = mid.recognize({ acceptedAnswers: ['cat'], language: 'en' });
    await flush();
    expect(mid.bufferedChunks()).toBeGreaterThan(0); // still recording
    mid.cancel();
    await q;
    expect(mid.bufferedChunks()).toBe(0);
  });
});
