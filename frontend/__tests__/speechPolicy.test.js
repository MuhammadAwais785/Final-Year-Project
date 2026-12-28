import { calibrateSpeech } from '../scripts/calibrateSpeech';
import { classifyScore, scoringPolicy } from '../src/modules/m04_speech_ai/speechPolicy';
import { evaluateTranscript } from '../src/modules/m04_speech_ai/speechResult';
import { resolveSpeechTurn } from '../src/modules/m03_games/speechTurn';
import { createPracticeRound } from '../src/modules/m03_games/practiceRound';
import { soundItem } from '../src/modules/m03_games/soundContent';
import { SOUND_TEXT } from '../src/modules/m03_games/soundText';
import { toSyncPayload } from '../src/modules/m08_sync/syncService';

test('a rule change can only affect a later round of the same language, task, band and level', () => {
  const group = { language: 'ur', task: 'imitation', age: 6, level: 2 };
  const overrides = { 'ur/imitation/5/2': { partial: 50, correct: 85 } };
  const active = scoringPolicy(group, overrides);
  overrides['ur/imitation/5/2'].correct = 70;
  expect(Object.isFrozen(active)).toBe(true);
  expect(classifyScore(70, active)).toBe('partial');
  expect(classifyScore(70, scoringPolicy(group, overrides))).toBe('recognized');
  overrides['ur/imitation/5/2'].correct = 85;
  for (const change of [{ language: 'en' }, { age: 4 }, { task: 'nature' }, { level: 3 }]) {
    expect(scoringPolicy({ ...group, ...change }, overrides).correct).toBe(70);
  }
  overrides['ur/imitation/5/2'].correct = 40;
  expect(scoringPolicy(group, overrides)).toEqual(scoringPolicy(group));
});

test.each([
  ['en', 'ma', 'ma ma', 'ba'],
  ['ur', 'ما', 'ما ما', 'با'],
])('%s one syllable earns a supported retry, full repetition passes and a different consonant fails', (language, one, both, other) => {
  const item = soundItem('ma-ma');
  const round = createPracticeRound({
    content: { speechTask: 'imitation', itemById: soundItem }, itemIds: [item.id],
    language, age: 4, roundSize: 1,
  });
  const judge = (heard, confidence = 0.9) => evaluateTranscript({
    language, level: item.level, acceptedAnswers: item[language].accepted,
    policy: round.policy, heard, confidence,
  });
  expect(round.policy).toMatchObject({ level: 2, band: 4, language });
  expect(judge(other)).toMatchObject({ status: 'incorrect', score: 0 });
  expect(judge(both, 0.3)).toMatchObject({ status: 'inconclusive', score: null });
  const result = judge(one);
  expect(result).toMatchObject({ status: 'partial', score: 50 });
  const text = SOUND_TEXT[language];
  const first = resolveSpeechTurn({ round, item, text, language, result, at: 1 });
  expect(first.phase).toBe('retry');
  expect(first.view.message).toBe(text.close);
  expect(first.state.results).toHaveLength(0);
  expect(first.state.attemptLog[0]).toMatchObject({ status: 'partial', score: 50 });
  const next = resolveSpeechTurn({ round: first.state, item, text, language, result: judge(both), at: 2 });
  expect(next.phase).toBe('correct');
  expect(next.state.policy).toBe(round.policy);
  expect(next.state.firstTryRun).toBe(0);
  const attempt = { ...first.state.attemptLog[0], sessionClientId: 'round', heard: 'private' };
  const payload = toSyncPayload({ attempts: [attempt] });
  expect(payload.attempts[0]).toMatchObject({ status: 'partial', score: 50 });
  expect(payload.attempts[0]).not.toHaveProperty('heard');
});

test('four-letter word omission is a retry, a different short word never passes', () => {
  const acceptedAnswers = ['ball'];
  expect(evaluateTranscript({ acceptedAnswers, heard: 'bll' })).toMatchObject({ status: 'partial', score: 50 });
  expect(evaluateTranscript({ acceptedAnswers, heard: 'bell' }).status).toBe('incorrect');
  expect(evaluateTranscript({ acceptedAnswers: ['ma'], level: 1, heard: 'ba ma' }).status).toBe('incorrect');
});

test('threshold proposals only use calibration speakers and expose missing labels and coverage', () => {
  const group = { language: 'ur', task: 'imitation', band: 4, level: 2 };
  const trial = (speaker, expected, score) => ({
    ...group, speaker, expected, score, split: speaker === 1 ? 'calibration' : 'validation',
  });
  const rows = [trial(1, 'incorrect', 0), trial(1, 'partial', 70), trial(1, 'recognized', 100)];
  const key = 'ur/imitation/4/2';
  const { candidate } = calibrateSpeech(rows)[key];
  expect(candidate.correct).toBe(100);
  const validation = [trial(2, 'incorrect', 0), trial(2, 'partial', 50),
    trial(2, 'recognized', 70), trial(2, 'recognized', null)];
  const report = calibrateSpeech([...rows, ...validation])[key];
  expect(report.candidate).toEqual(candidate);
  expect(report.validationCandidate.coverage).toBe(0.75);
  expect(report.validationCurrent.balancedAccuracy).toBe(1);
  expect(report.validationCandidate.balancedAccuracy).toBeLessThan(1);
  expect(calibrateSpeech(rows.slice(1))[key]).toMatchObject({ missingLabels: true, candidate: null });
  expect(() => calibrateSpeech([...rows, { ...validation[0], speaker: 1 }])).toThrow(/speaker/);
  expect(() => calibrateSpeech([{ ...rows[0], transcript: 'private' }])).toThrow(/Invalid fields/);
});
