/**
 * M04 — Speech AI: Whisper recogniser unit tests (Phase 2 readiness)
 *
 * Verifies the Whisper wrapper contract with a mocked native whisper.rn context:
 *   - language: 'ur' / 'en' forced and acceptedAnswers passed as Whisper prompt
 *   - status rules: no_response, inconclusive (< 0.6), recognized, incorrect
 *   - Sound Imitation level thresholds (40 / 50 / 60) via recognize({ ..., level })
 *   - cancel() stops capture immediately and resolves as no_response
 *   - mic permission denied resolves immediately as no_response
 */

jest.mock('../src/utils/permissions', () => ({
  requestMicrophone: jest.fn().mockResolvedValue('granted'),
}));

jest.mock('../src/utils/constants', () => ({
  GAME: { LISTEN_MS: 6000 },
  SPEECH: { CONFIDENCE_MIN: 0.6, SCORE_PASS: 60 },
  SPEECH_AUDIO: jest.requireActual('../src/utils/constants').SPEECH_AUDIO,
  IMITATION: { PHONEME_PASS: 40, SYLLABLE_PASS: 50, WORD_PASS: 60 },
  LEVELS: [1, 2, 3],
}));

const {
  createWhisperRecognizer,
  createLazyWhisperContext,
  evaluateTranscript,
  audioCtxFor,
  scoreVoiceEnergy,
  WHISPER_MODELS,
} = require('../src/modules/m04_speech_ai/whisperEngine');
const { SPEECH_AUDIO } = require('../src/utils/constants');
const { runWhisperSmokeCheck } = require('../src/modules/m04_speech_ai/whisperSmokeTest');

describe('evaluateTranscript', () => {
  test('a level-1 pass from voice energy alone reports no transcript (the "I heard" card stays hidden)', () => {
    const res = evaluateTranscript({ heard: '', acceptedAnswers: ['aa'], level: 1, audioStats: { durationMs: 900, avgRms: 0.2 } });
    expect(res.status).toBe('recognized');
    expect(res.heard).toBeNull();
  });

  test('empty transcript returns no_response', () => {
    expect(evaluateTranscript({ heard: '  ', acceptedAnswers: ['apple'] }).status).toBe('no_response');
  });

  test('low confidence returns inconclusive (BR-22)', () => {
    const res = evaluateTranscript({ heard: 'apple', confidence: 0.4, acceptedAnswers: ['apple'] });
    expect(res.status).toBe('inconclusive');
  });

  test('exact English and Urdu words return recognized', () => {
    expect(evaluateTranscript({ heard: 'apple', confidence: 0.9, acceptedAnswers: ['apple'] }).status).toBe('recognized');
    expect(evaluateTranscript({ heard: 'سیب', confidence: 0.9, acceptedAnswers: ['سیب'] }).status).toBe('recognized');
  });

  test('uses level thresholds (40/50/60) when level is provided for Sound Imitation', () => {
    const level1 = evaluateTranscript({ heard: 'aaa', confidence: 0.9, acceptedAnswers: ['aa', 'ah'], level: 1 });
    expect(level1.status).toBe('recognized');
    expect(level1.score).toBeGreaterThanOrEqual(40);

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

describe('createWhisperRecognizer', () => {
  test('forces language, passes accepted answers as prompt, never saves audio', async () => {
    const { recognizer, context } = build({ context: fakeContext({ text: 'بلی۔' }) });
    const res = await recognizer.recognize({ acceptedAnswers: ['بلی', 'بلّی'], language: 'ur', listenMs: 2000 });
    expect(context.transcribeData).toHaveBeenCalledTimes(1);
    const [data, opts] = context.transcribeData.mock.calls[0];
    expect(data).toBeInstanceOf(ArrayBuffer);
    expect(opts).toEqual(expect.objectContaining({ language: 'ur', prompt: 'بلی, بلّی', maxThreads: 4, temperatureInc: 0 }));
    expect(opts.audioCtx).toBeGreaterThanOrEqual(SPEECH_AUDIO.MIN_AUDIO_CTX);
    expect([audioCtxFor(2), audioCtxFor(10), audioCtxFor(60)]).toEqual([256, 564, 1500]);
    expect(opts.audioCtx).toBeLessThanOrEqual(1500);
    expect(res).toEqual(expect.objectContaining({ status: 'recognized', heard: 'بلی', score: 100 }));
  });

  test('Urdu prompt holds only Urdu-script answers; Roman spelling heard still scores', async () => {
    const { recognizer, context } = build({ context: fakeContext({ text: 'Nila.' }) });
    const res = await recognizer.recognize({ acceptedAnswers: ['نیلا', 'neela', 'nila'], language: 'ur' });
    expect(context.transcribeData.mock.calls[0][1].prompt).toBe('نیلا');
    expect(res.status).toBe('recognized');
  });

  test('English prompt keeps only Latin answers', async () => {
    const { recognizer, context } = build({ context: fakeContext({ text: 'cat' }) });
    await recognizer.recognize({ acceptedAnswers: ['cat', 'بلی'], language: 'en' });
    expect(context.transcribeData.mock.calls[0][1].prompt).toBe('cat');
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
    expect(res.status).toBe('no_response');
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

  test('level 1: empty transcript but clear voiced sound uses the energy fallback', async () => {
    const { recognizer } = build({ stream: fakeStream({ ms: 800, amp: 0.3 }), context: fakeContext({ text: '' }) });
    const res = await recognizer.recognize({ acceptedAnswers: ['آ'], language: 'ur', level: 1 });
    expect(res.status).toBe('recognized');
    expect(res.score).toBeGreaterThanOrEqual(40);
  });

  test('level 1 energy fallback is not used for words (level 3)', async () => {
    const { recognizer } = build({ stream: fakeStream({ ms: 800, amp: 0.3 }), context: fakeContext({ text: '' }) });
    const res = await recognizer.recognize({ acceptedAnswers: ['cat'], language: 'en', level: 3 });
    expect(res.status).toBe('no_response');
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

  test('mic denied resolves no_response and never records', async () => {
    const { recognizer, stream, context } = build({ mic: 'denied' });
    const res = await recognizer.recognize({ acceptedAnswers: ['cat'], language: 'en' });
    expect(res.status).toBe('no_response');
    expect(stream.start).not.toHaveBeenCalled();
    expect(context.transcribeData).not.toHaveBeenCalled();
  });

  test('model load failure resolves no_response', async () => {
    const recognizer = createWhisperRecognizer({
      getContext: async () => { throw new Error('no model'); },
      audioStream: fakeStream(),
      checkMicrophone: async () => 'granted',
    });
    expect((await recognizer.recognize({ acceptedAnswers: ['cat'], language: 'en' })).status).toBe('no_response');
  });

  test('transcription error resolves no_response', async () => {
    const ctx = { transcribeData: () => ({ stop: async () => {}, promise: Promise.reject(new Error('x')) }) };
    const recognizer = createWhisperRecognizer({
      getContext: async () => ctx,
      audioStream: fakeStream(),
      checkMicrophone: async () => 'granted',
      setTimeout: (fn) => setTimeout(fn, 0),
    });
    expect((await recognizer.recognize({ acceptedAnswers: ['cat'], language: 'en' })).status).toBe('no_response');
  });

  test('documents quantized and tiny multilingual model sizes', () => {
    expect(WHISPER_MODELS.TINY_QUANTIZED.approxMb).toBeLessThan(WHISPER_MODELS.TINY.approxMb);
    expect(WHISPER_MODELS.TINY.multilingual).toBe(true);
  });

  test('Level 1 single-sound voice-energy fallback passes sustained vocalisation when STT is empty', () => {
    expect(scoreVoiceEnergy({ durationMs: 500, avgRms: 0.2, level: 1 })).toBeGreaterThanOrEqual(40);
    expect(scoreVoiceEnergy({ durationMs: 500, avgRms: 0.2, level: 3 })).toBe(0);

    const res = evaluateTranscript({
      heard: '',
      acceptedAnswers: ['آ', 'آہ'],
      level: 1,
      audioStats: { durationMs: 400, avgRms: 0.035 },
    });
    expect(res.status).toBe('recognized');
    expect(res.score).toBeGreaterThanOrEqual(40);
    expect(scoreVoiceEnergy({ durationMs: 500, avgRms: 0.05, level: 1 })).toBe(55);
    expect(scoreVoiceEnergy({ durationMs: 500, avgRms: 0.029, level: 1 })).toBe(0);
  });

  test('createLazyWhisperContext caches initialization and retries after failure', async () => {
    const initWhisper = jest.fn()
      .mockRejectedValueOnce(new Error('load failed'))
      .mockResolvedValueOnce({ transcribeData: jest.fn() });

    const getContext = createLazyWhisperContext({ initWhisper, modelAsset: 'ggml-tiny-q5_1.bin' });
    await expect(getContext()).rejects.toThrow('load failed');

    const ctx1 = await getContext();
    const ctx2 = await getContext();
    expect(ctx1).toBe(ctx2);
    expect(initWhisper).toHaveBeenCalledTimes(2);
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
