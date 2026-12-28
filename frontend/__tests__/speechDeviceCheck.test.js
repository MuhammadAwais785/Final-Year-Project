import { createSpeechCheck } from '../src/modules/m04_speech_ai/deviceCheck/speechCheck';
import { checkMetrics } from '../src/modules/m04_speech_ai/deviceCheck/checkMetrics';
import { scoringPolicy } from '../src/modules/m04_speech_ai/speechPolicy';

const policy = scoringPolicy({ language: 'ur', age: 4 });
const attempt = { promptId: 'apple', status: 'recognized', score: 100 };

test('one opt-in round, anonymous rows and a single frame per automatic attempt', () => {
  const check = createSpeechCheck({ clock: () => 2400 });
  expect(check.begin(policy)).toBeNull();
  check.arm('quiet');
  check.network({ isConnected: false });
  const trial = check.begin(policy);
  trial.onSpeechEnd(1000);
  const feedback = trial.answer({ ...attempt, heard: 'private', childId: 'secret', at: 456 });
  trial.answer(attempt);
  trial.failed();
  feedback();
  feedback();
  check.begin(policy).answer({ ...attempt, judgedBy: 'parent' });
  expect(check.snapshot()).toMatchObject({ failures: 0, network: 'offline' });
  check.network({ isConnected: true });
  expect(check.begin({ ...policy })).toBeNull();
  expect(check.snapshot()).toMatchObject({ phase: 'review', network: 'mixed' });
  expect(check.snapshot().rows).toEqual([{ ...attempt, delayMs: 1400 }]);
  check.reveal();
  expect(check.snapshot().phase).toBe('review');
  check.label(0, 'partial');
  check.reveal();
  check.label(0, 'recognized');
  expect(check.snapshot().phase).toBe('results');
  expect(check.snapshot().rows[0].expected).toBe('partial');
});

test('late callbacks, interrupted listens and faults do not manufacture answers or times', () => {
  let now = 20;
  const check = createSpeechCheck({ now: () => now });
  check.arm('noisy');
  const stale = check.begin(policy);
  check.begin(policy).interrupted();
  stale.answer(attempt);
  check.begin(policy).failed();
  const trial = check.begin(policy);
  trial.onSpeechEnd(1);
  const feedback = trial.answer(attempt);
  now = check.snapshot().expires;
  feedback();
  expect(check.begin(policy)).toBeNull();
  expect(check.snapshot()).toMatchObject({
    phase: 'review', expired: true, failures: 1, interruptions: 1, rows: [{ ...attempt, delayMs: null }],
  });
  check.clear();
  check.arm('quiet');
  const pending = check.begin(policy);
  check.clear();
  pending.answer(attempt);
  expect(check.snapshot()).toEqual({ phase: 'idle' });
});

test('separate full-word decisions, missing speech, silent false accepts and skips', () => {
  const metrics = checkMetrics([
    ['recognized', 'recognized'], ['recognized', 'partial'], ['recognized', 'inconclusive'],
    ['recognized', 'no_response'], ['partial', 'recognized'], ['incorrect', 'partial'],
    ['silence', 'recognized'], ['skip', 'incorrect'],
  ].map(([expected, status]) => ({ expected, status })));
  expect(metrics).toMatchObject({
    tp: 1, fp: 1, fn: 1, tn: 1, coverage: 4 / 6, targetRate: 1 / 4, skipped: 1,
    accuracy: 0.5, f1: 0.5, precision: 0.5, recall: 0.5, specificity: 0.5,
    missedVoice: 1, unclear: 1, silence: 1, silentAccepts: 1,
  });
  expect(checkMetrics([])).toMatchObject({
    coverage: null, accuracy: null, targetRate: null, timing: { median: null, p95: null, max: null },
  });
});

test('compare raw times before rounding, including the exact SRS boundaries', () => {
  const rows = [3000, 100, 1000.01, 99, 1000, 3001, null].map((delayMs) => ({
    expected: 'partial', status: 'inconclusive', delayMs,
  }));
  rows.push({ expected: 'skip', status: 'incorrect', delayMs: 8800 });
  expect(checkMetrics(rows).timing).toEqual({
    count: 6, median: (1000 + 1000.01) / 2, p95: 3001, max: 3001, ideal: 1, per1: 3, fr13: 5,
  });
});
