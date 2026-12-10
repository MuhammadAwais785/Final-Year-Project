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
  IMITATION: { PHONEME_PASS: 40, SYLLABLE_PASS: 50, WORD_PASS: 60 },
  LEVELS: [1, 2, 3],
}));

const { createWhisperRecognizer, evaluateTranscript, WHISPER_MODELS } = require('../src/modules/m04_speech_ai/whisperEngine');

describe('evaluateTranscript', () => {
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

describe('createWhisperRecognizer', () => {
  test('forces Urdu language and passes acceptedAnswers as Whisper prompt', async () => {
    const stop = jest.fn();
    let emit = null;
    const transcribeRealtime = jest.fn().mockResolvedValue({
      stop,
      subscribe: (cb) => { emit = cb; },
    });

    const recognizer = createWhisperRecognizer({
      getContext: async () => ({ transcribeRealtime }),
      checkMicrophone: async () => 'granted',
    });

    const promise = recognizer.recognize({
      acceptedAnswers: ['بلی', 'بلّی'],
      language: 'ur',
      listenMs: 2000,
    });

    // Wait a tick for async transcribeRealtime setup
    await new Promise((r) => setImmediate(r));
    expect(transcribeRealtime).toHaveBeenCalledWith(expect.objectContaining({
      language: 'ur',
      prompt: 'بلی, بلّی',
      audioOutputPath: undefined,
    }));

    emit({ isCapturing: false, data: { result: 'بلی', confidence: 0.91 } });
    const res = await promise;
    expect(res.status).toBe('recognized');
    expect(res.heard).toBe('بلی');
    expect(res.score).toBe(100);
  });

  test('cancel() stops capture and resolves with no_response', async () => {
    const stop = jest.fn();
    const transcribeRealtime = jest.fn().mockResolvedValue({
      stop,
      subscribe: () => {},
    });

    const recognizer = createWhisperRecognizer({
      getContext: async () => ({ transcribeRealtime }),
      checkMicrophone: async () => 'granted',
    });

    const promise = recognizer.recognize({ acceptedAnswers: ['cat'], language: 'en', listenMs: 5000 });
    await new Promise((r) => setImmediate(r));
    recognizer.cancel();

    const res = await promise;
    expect(stop).toHaveBeenCalled();
    expect(res.status).toBe('no_response');
  });

  test('returns no_response immediately if mic permission is denied', async () => {
    const getContext = jest.fn();
    const recognizer = createWhisperRecognizer({
      getContext,
      checkMicrophone: async () => 'denied',
    });

    const res = await recognizer.recognize({ acceptedAnswers: ['cat'], language: 'en', listenMs: 5000 });
    expect(res.status).toBe('no_response');
    expect(getContext).not.toHaveBeenCalled();
  });

  test('documents quantized and tiny multilingual model sizes', () => {
    expect(WHISPER_MODELS.TINY_QUANTIZED.approxMb).toBeLessThan(WHISPER_MODELS.TINY.approxMb);
    expect(WHISPER_MODELS.TINY.multilingual).toBe(true);
  });
});
