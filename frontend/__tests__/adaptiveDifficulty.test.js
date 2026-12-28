import { difficultyReport, compactLevelRounds } from '../../backend/src/shared/levelProgress';
import { ACTIVITIES, practiceIds } from '../../backend/src/shared/practiceCatalog';
import { paceFor, scoredResponse } from '../../backend/src/shared/difficultyPolicy';
import { buildLearningPath } from '../src/modules/m06_difficulty/learningPath';
import { createPracticeRound } from '../src/modules/m03_games/practiceRound';
import { objectItemIds } from '../src/modules/m03_games/objectNamingContent';
import { pictureArea } from '../src/modules/m01_onboarding/goalRules';
import { soundHistory } from '../test-utils/levelHistory';

const activity = ACTIVITIES.SOUND_IMITATION;
const sound = (data) => difficultyReport(data).levels.find((row) => row.activity === activity);

test.each([
  [null, 0, 'normal'], [6900, 2, 'normal'], [3000, 3, 'normal'], [3001, 3, 'gentle'],
  [6000, 4, 'gentle'], [6001, 4, 'slow'], [11000, 4, 'normal'],
])('pace for %s ms across %s reliable answers', (mean, n, expected) => {
  expect(paceFor(mean, n)).toBe(expected);
});

test('zero onset is valid, unclear audio, parent help and unscored turns carry no timing', () => {
  const answer = { status: 'recognized', score: 95, responseMs: 0 };
  expect(scoredResponse(answer)).toEqual({ score: 95, responseMs: 0 });
  for (const change of [{ status: 'inconclusive' }, { status: 'no_response' }, { judgedBy: 'parent' }]) {
    expect(scoredResponse({ ...answer, ...change })).toEqual({ score: null });
  }
  for (const responseMs of [-1, 0.5, 10001]) {
    expect(scoredResponse({ ...answer, responseMs })).toEqual({ score: 95 });
  }
});

test('replay preserves every decision and ignores duplicate attempts and partial rounds', () => {
  const data = soundHistory();
  data.attempts.forEach((a) => { a.responseMs = 4000; });
  data.attempts.push({ ...data.attempts[0] });
  data.sessions.push({ ...data.sessions[0], clientId: 'partial', partial: true });
  const report = difficultyReport(data);
  expect(report.evaluations).toHaveLength(4);
  expect(report.evaluations[0]).toMatchObject({ reason: 'unlocked', from: 1, to: 2 });
  expect(report.evaluations[3]).toMatchObject({ reason: 'practice', tries: 6, timed: 6 });
  expect(sound(data).recent).toMatchObject({ pace: 'gentle', timed: 24, accuracy: 100 });
  const archive = compactLevelRounds(data.sessions, data.attempts, data.childId);
  expect(difficultyReport({ levelArchive: archive, childId: data.childId, age: 5 })).toEqual(report);
  expect(difficultyReport({ ...data, levelArchive: archive })).toEqual(report);
  expect(difficultyReport({ ...data, childId: 'other' }).evaluations).toEqual([]);
});

test('manual practice cannot unlock a level, and a missing score cannot demote one', () => {
  const data = soundHistory();
  data.sessions[3].manualLevel = true;
  expect(sound(data).level).toBe(1);
  expect(difficultyReport(data).evaluations[0].reason).toBe('manual');
  data.sessions[3].manualLevel = false;
  data.attempts.filter((a) => a.sessionClientId === 'sound-3').forEach((a) => {
    a.hintLevel = 1;
    a.responseMs = 7000;
  });
  expect(difficultyReport(data).evaluations[0]).toMatchObject({ reason: 'insufficient', hints: 6, timed: 0 });
  expect(sound(data).level).toBe(1);
});

test('old or damaged timing summaries leave the archived mastery evidence intact', () => {
  const data = soundHistory();
  const levelArchive = compactLevelRounds(data.sessions, data.attempts, data.childId);
  delete levelArchive[0].metrics;
  levelArchive[1].metrics = { review: {}, timed: 8000, totalMs: -1 };
  const result = sound({ childId: data.childId, age: 5, levelArchive });
  expect(result.level).toBe(2);
  expect(result.recent).toMatchObject({ timed: 0, responseMs: null, tries: 12, accuracy: 100 });
});

test('only scored screening answers set the initial pace, then game timing takes over', () => {
  const baseline = { responseMs: 4000, responses: ['said', 'incorrect', 'unclear']
    .map((result) => ({ result, responseMs: 4000 })) };
  const pace = (data) => buildLearningPath({ levels: difficultyReport(data).levels, baseline }).plans[activity].pace;
  expect(pace({})).toBe('normal');
  baseline.responses.push({ result: 'said', responseMs: 4000 });
  expect(pace({})).toBe('gentle');
  const data = soundHistory(['speech']);
  data.attempts.forEach((a) => { a.responseMs = 2000; });
  expect(pace(data)).toBe('normal');
});

test('screening prioritises weak areas while preserving variety and locked levels', () => {
  const pictures = ACTIVITIES.OBJECT_NAMING;
  const baseline = { areas: [{ skill: 'naming_animals', attempted: 3, named: 0 }] };
  const { plans, recommended } = buildLearningPath({
    levels: difficultyReport({ age: 5 }).levels, baseline, age: 5, preferences: { [pictures]: 3 },
  });
  expect(recommended).toBe(pictures);
  expect(plans[pictures]).toMatchObject({ level: 1, manualLevel: false, focusSkill: 'naming_animals' });
  const { promptIds } = createPracticeRound({ plan: plans[pictures], age: 5, language: 'en', roundSize: 6,
    content: { activity: pictures, itemIds: objectItemIds }, random: () => 0.99 });
  expect(new Set(promptIds).size).toBe(6);
  const animals = promptIds.filter((id) => pictureArea[id] === 'naming_animals');
  expect(animals.length).toBeGreaterThanOrEqual(3);
  expect(animals.length).toBeLessThan(6);
  expect(promptIds.every((id) => practiceIds(pictures, 1, 5).includes(id))).toBe(true);
  const review = ['duck', 'bird'];
  const again = createPracticeRound({ plan: { ...plans[pictures], review }, age: 5, language: 'en', roundSize: 6,
    content: { activity: pictures, itemIds: objectItemIds }, random: () => 0.99 });
  expect(again.promptIds).toEqual(expect.arrayContaining(review));
  expect(again.promptIds.filter((id) => pictureArea[id] === 'naming_animals')).toHaveLength(4);
});

test('practice replaces old screening evidence and recommendations rotate after repeated play', () => {
  const data = soundHistory();
  const baseline = { areas: [{ skill: 'sounds', attempted: 4, named: 0 }] };
  const focus = { [activity]: ['sounds'] };
  const build = (history) => buildLearningPath({ ...history, levels: difficultyReport(history).levels, baseline, focus });
  expect(build({}).recommended).toBe(activity);
  expect(build(data).skills.find((s) => s.skill === 'sounds')).toMatchObject({ accuracy: 100, weak: false });
  expect(build(data).recommended).not.toBe(activity);
});
