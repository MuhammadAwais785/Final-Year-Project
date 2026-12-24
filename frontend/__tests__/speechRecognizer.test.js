/**
 * M04 — Speech AI: Mock recogniser tests
 *
 * Covers the status rules from README.md §Status rule (TD-07 to TD-11).
 *
 * TD-07: no_response  — nothing said within listenMs
 * TD-08: inconclusive — confidence below minimum (simulate 'unclear')
 * TD-09: recognized   — heard matches accepted answer AND score >= threshold
 * TD-10: incorrect    — clear speech but wrong word or score below threshold
 * TD-11: cancel()     — pending recognize() resolves with no_response
 */

// Mock __DEV__ global (React Native sets this; Jest does not)
global.__DEV__ = true;

// Mock permissions util — mic is always granted in tests (no native modules in Jest)
jest.mock('../src/utils/permissions', () => ({
  hasMicrophonePermission: jest.fn().mockResolvedValue(true),
}));

// Mock constants — provide GAME, SPEECH, IMITATION, and LEVELS values without React Native
jest.mock('../src/utils/constants', () => ({
  GAME: { LISTEN_MS: 6000 },
  SPEECH: { CONFIDENCE_MIN: 0.6, SCORE_PASS: 60 },
  IMITATION: { PHONEME_PASS: 40, SYLLABLE_PASS: 50, WORD_PASS: 60 },
  LEVELS: [1, 2, 3],
}));

// We re-import inside each test so the mock resets cleanly
let mod;
beforeEach(() => {
  jest.resetModules();
  mod = require('../src/modules/m04_speech_ai/mockRecognizer');
});

describe('speechRecognizer — status rules', () => {
  test('TD-07: returns no_response when the child stays silent', async () => {
    const { speechRecognizer } = mod;
    speechRecognizer.simulate('silence');
    const result = await speechRecognizer.recognize({
      acceptedAnswers: ['cat'],
      language: 'en',
      listenMs: 100,
    });
    expect(result.status).toBe('no_response');
    expect(result.heard).toBeNull();
    expect(result.score).toBe(0);
  });

  test('default (no simulate) returns recognized so the games can be played', async () => {
    const { speechRecognizer } = mod;
    const result = await speechRecognizer.recognize({
      acceptedAnswers: ['cat'],
      language: 'en',
      listenMs: 100,
    });
    expect(result.status).toBe('recognized');
    expect(result.heard).toBe('cat');
  });

  test('TD-08: returns inconclusive when simulated unclear', async () => {
    const { speechRecognizer } = mod;
    speechRecognizer.simulate('unclear');
    const result = await speechRecognizer.recognize({
      acceptedAnswers: ['cat'],
      language: 'en',
      listenMs: 100,
    });
    expect(result.status).toBe('inconclusive');
    expect(result.confidence).toBeLessThan(0.6);
  });

  test('TD-09: returns recognized when simulated correct', async () => {
    const { speechRecognizer } = mod;
    speechRecognizer.simulate('correct');
    const result = await speechRecognizer.recognize({
      acceptedAnswers: ['apple', 'سیب'],
      language: 'en',
      listenMs: 100,
    });
    expect(result.status).toBe('recognized');
    expect(result.score).toBeGreaterThanOrEqual(60);
    expect(result.heard).toBe('apple');
  });

  test('TD-10: returns incorrect when simulated wrong', async () => {
    const { speechRecognizer } = mod;
    speechRecognizer.simulate('wrong');
    const result = await speechRecognizer.recognize({
      acceptedAnswers: ['ball'],
      language: 'en',
      listenMs: 100,
    });
    expect(result.status).toBe('incorrect');
    expect(result.confidence).toBeGreaterThanOrEqual(0.6);
  });

  test('TD-11: cancel() resolves pending recognize() as no_response', async () => {
    const { speechRecognizer } = mod;
    speechRecognizer.simulate('correct'); // would be recognized, but we cancel
    const promise = speechRecognizer.recognize({
      acceptedAnswers: ['dog'],
      language: 'en',
      listenMs: 5000, // long wait
    });
    speechRecognizer.cancel();
    const result = await promise;
    expect(result.status).toBe('no_response');
  });

  test('simulate is single-use — next call without simulate returns recognized', async () => {
    const { speechRecognizer } = mod;
    speechRecognizer.simulate('wrong');
    // consume the simulated outcome
    await speechRecognizer.recognize({ acceptedAnswers: ['a'], listenMs: 100 });
    // next call with no simulate
    const result = await speechRecognizer.recognize({ acceptedAnswers: ['a'], listenMs: 100 });
    expect(result.status).toBe('recognized');
  });
  test('a new recognize() resolves the earlier pending one as no_response', async () => {
    const { speechRecognizer } = mod;
    const first = speechRecognizer.recognize({ acceptedAnswers: ['cat'], listenMs: 5000 });
    const second = speechRecognizer.recognize({ acceptedAnswers: ['dog'], listenMs: 100 });
    expect((await first).status).toBe('no_response');
    expect((await second).status).toBe('recognized');
  });

  test('mic denied → no_response now and on the next call, without a wait', async () => {
    const { hasMicrophonePermission } = require('../src/utils/permissions');
    hasMicrophonePermission.mockResolvedValueOnce(false);
    const { speechRecognizer } = mod;
    speechRecognizer.simulate('correct');
    const first = await speechRecognizer.recognize({ acceptedAnswers: ['cat'], listenMs: 5000 });
    expect(first.status).toBe('no_response');
    expect(first.heard).toBeNull();
    const second = await speechRecognizer.recognize({ acceptedAnswers: ['cat'], listenMs: 5000 });
    expect(second.status).toBe('no_response');
  });

  test('accepts optional level parameter for Sound Imitation without breaking', async () => {
    const { speechRecognizer } = mod;
    speechRecognizer.simulate('correct');
    const ok = await speechRecognizer.recognize({
      acceptedAnswers: ['aa', 'ah'],
      language: 'en',
      listenMs: 100,
      level: 1,
    });
    expect(ok.status).toBe('recognized');

    speechRecognizer.simulate('wrong');
    const wrong = await speechRecognizer.recognize({
      acceptedAnswers: ['aa', 'ah'],
      language: 'en',
      listenMs: 100,
      level: 1,
    });
    expect(wrong.status).toBe('incorrect');
  });
});
