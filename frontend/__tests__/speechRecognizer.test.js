import { createMockRecognizer } from '../test-utils/mockRecognizer';
import { hasMicrophonePermission } from '../src/utils/permissions';

jest.mock('../src/utils/permissions', () => ({
  hasMicrophonePermission: jest.fn().mockResolvedValue(true),
}));

let speechRecognizer;
beforeEach(() => {
  speechRecognizer = createMockRecognizer({ checkPermission: hasMicrophonePermission });
});

describe('speechRecognizer — status rules', () => {
  test('returns no_response when the child stays silent', async () => {
    speechRecognizer.simulate('silence');
    const result = await speechRecognizer.recognize({
      acceptedAnswers: ['cat'],
      language: 'en',
      listenMs: 100,
    });
    expect(result.status).toBe('no_response');
    expect(result.heard).toBeNull();
    expect(result.score).toBeNull();
  });

  test('default (no simulate) returns recognized so the games can be played', async () => {
    const result = await speechRecognizer.recognize({
      acceptedAnswers: ['cat'],
      language: 'en',
      listenMs: 100,
    });
    expect(result.status).toBe('recognized');
    expect(result.heard).toBe('cat');
  });

  test('returns inconclusive when simulated unclear', async () => {
    speechRecognizer.simulate('unclear');
    const result = await speechRecognizer.recognize({
      acceptedAnswers: ['cat'],
      language: 'en',
      listenMs: 100,
    });
    expect(result.status).toBe('inconclusive');
    expect(result.score).toBeNull();
    expect(result.confidence).toBeLessThan(0.6);
  });

  test('returns recognized when simulated correct', async () => {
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

  test('returns incorrect when simulated wrong', async () => {
    speechRecognizer.simulate('wrong');
    const result = await speechRecognizer.recognize({
      acceptedAnswers: ['ball'],
      language: 'en',
      listenMs: 100,
    });
    expect(result.status).toBe('incorrect');
    expect(result.confidence).toBeGreaterThanOrEqual(0.6);
  });

  test('cancel() resolves pending recognize() as no_response', async () => {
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
    speechRecognizer.simulate('wrong');
    // consume the simulated outcome
    await speechRecognizer.recognize({ acceptedAnswers: ['a'], listenMs: 100 });
    // next call with no simulate
    const result = await speechRecognizer.recognize({ acceptedAnswers: ['a'], listenMs: 100 });
    expect(result.status).toBe('recognized');
  });
  test('a new recognize() resolves the earlier pending one as no_response', async () => {
    const first = speechRecognizer.recognize({ acceptedAnswers: ['cat'], listenMs: 5000 });
    const second = speechRecognizer.recognize({ acceptedAnswers: ['dog'], listenMs: 100 });
    expect((await first).status).toBe('no_response');
    expect((await second).status).toBe('recognized');
  });

  test('mic denied → no_response now and on the next call, without a wait', async () => {
    hasMicrophonePermission.mockResolvedValueOnce(false);
    speechRecognizer.simulate('correct');
    const first = await speechRecognizer.recognize({ acceptedAnswers: ['cat'], listenMs: 5000 });
    expect(first.status).toBe('no_response');
    expect(first.heard).toBeNull();
    const second = await speechRecognizer.recognize({ acceptedAnswers: ['cat'], listenMs: 5000 });
    expect(second.status).toBe('no_response');
  });

  test('accepts optional level parameter for Sound Imitation without breaking', async () => {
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
