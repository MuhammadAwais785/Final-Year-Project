import AsyncStorage from '@react-native-async-storage/async-storage';
import serverCatalog from '../../backend/src/models/skillPrompts';
import { changeLifecycle, createDraft, finalizeGoals, needsGoalReview } from '../src/modules/m01_onboarding/goalPlan';
import { DAY_MS, deadline, evaluateGoalsProgress, goalCatalog, targetLimit, validateGoals } from '../src/modules/m01_onboarding/goalRules';
import { getGoals, saveGoals } from '../src/modules/m01_onboarding/goalsStore';
import { goalReachedBy } from '../src/modules/m01_onboarding/goalMilestone';
import { getPracticeHistory, mergeSyncedSessions } from '../src/modules/m03_games/sessionStore';
import { SESSIONS } from '../src/utils/constants';
import { buildWeeklyReport } from '../src/modules/m10_reports/weeklyReport';

jest.mock('@react-native-async-storage/async-storage', () => {
  const data = new Map();
  return {
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => data.set(key, value),
    clear: async () => data.clear(),
  };
});

const start = Date.UTC(2026, 10, 1, 9);
const minute = 60000;
const plan = { start, offset: 300, frequency: 1, weeks: 1 };
const goals = [
  { id: 'time', type: 'daily_minutes', target: 5, plan },
  { id: 'words', type: 'weekly_words', target: 2, plan },
  { id: 'topic', type: 'skill', target: 1, skill: 'naming_objects', plan },
];
const session = (clientId, endMinute, changes) => ({
  childId: 'kid', clientId, practiced: 1, activity: 'object_naming',
  startedAt: start + (endMinute - 1) * minute, endedAt: start + endMinute * minute, ...changes,
});
const answer = (sessionClientId, promptId, changes) => ({
  sessionClientId, promptId, score: 90, hintLevel: 0, status: 'recognized', at: start + minute, ...changes,
});
const evaluate = (data) => evaluateGoalsProgress({ goals, now: start + DAY_MS, ...data });

beforeEach(async () => { await AsyncStorage.clear(); });

test('the app and server agree on every playable prompt for every skill', () => {
  const sorted = (catalog) => Object.fromEntries(Object.entries(catalog).map(([k, ids]) => [k, [...ids].sort()]));
  expect(sorted(goalCatalog)).toEqual(sorted(serverCatalog));
  expect(targetLimit('naming_objects')).toBe(6);
  expect(targetLimit('naming_animals')).toBe(5);
  expect(targetLimit('naming_food')).toBe(5);
  expect(targetLimit('colours')).toBe(10);
  expect(validateGoals(goals).valid).toBe(true);
});

test('count words once across games, excluding short sounds, partial rounds and unknown prompts', () => {
  const picture = session('picture', 1);
  const sessions = [picture, picture, session('sound', 2, { activity: 'sound_imitation' }),
    session('partial', 3, { partial: true }), session('other', 4)];
  const attempts = [answer('picture', 'ball'), answer('picture', 'ball'), answer('sound', 'word_ball'),
    answer('sound', 'aa'), answer('partial', 'car'), answer('other', 'unknown'), answer('other', 'apple', { hintLevel: 2 })];
  const [, words, topic] = evaluate({ sessions, attempts });
  expect(words).toMatchObject({ current: 2, status: 'completed', frequencyMet: 3 });
  expect(topic).toMatchObject({ current: 0, status: 'active', frequencyMet: 1 });
});

test('a skill needs two independent rounds, even when a retry or hint led to a correct answer', async () => {
  await saveGoals('kid', goals);
  const sessions = [session('first', 1), session('retry', 2), session('hint', 3), session('second', 4)];
  const attempts = [answer('first', 'ball'), answer('retry', 'ball', { status: 'incorrect' }),
    answer('retry', 'ball', { at: start + 2 * minute }), answer('hint', 'ball', { hintLevel: 1 }), answer('second', 'ball')];
  await mergeSyncedSessions('kid', sessions, attempts);
  expect(await goalReachedBy(sessions[2])).toBe(false);
  expect(await goalReachedBy(sessions[3])).toBe(true);
  expect(await goalReachedBy({ ...sessions[3], partial: true })).toBe(false);
  expect((await getPracticeHistory('other')).sessions).toHaveLength(0);
});

test('parent approvals keep practice credit but never establish vocabulary or skill, including after sync', () => {
  const sessions = [session('local', 1), session('remote', 2)];
  const attempts = [answer('local', 'ball', { judgedBy: 'parent' }), answer('remote', 'ball', { score: null })];
  const [, words, skill] = evaluate({ sessions, attempts });
  expect(words).toMatchObject({ current: 0, frequencyMet: 2 });
  expect(skill).toMatchObject({ current: 0, frequencyMet: 2 });
  const mixed = { sessions: [...sessions, session('one', 3), session('low', 4), session('other', 5, { childId: 'other' })],
    attempts: [...attempts, answer('one', 'ball', { score: 60 }), answer('low', 'ball', { score: 55 }),
      answer('other', 'ball')], childId: 'kid' };
  expect(evaluate(mixed)[1].current).toBe(1);
  expect(evaluate(mixed)[2].current).toBe(0);
  mixed.sessions.push(session('two', 6));
  mixed.attempts.push(answer('two', 'ball', { status: 'inconclusive', score: null }),
    answer('two', 'ball', { at: start + 2 * minute }));
  expect(evaluate(mixed)[2].current).toBe(1);
});

test('old summaries retain time and session frequency until the original attempts return', () => {
  const earlier = ['one', 'two'].map((id) => [id, start + 5 * minute, 3 * minute, 'object_naming', [['ball', 2]]]);
  const [time, words, skill] = evaluate({ earlier, now: start + 6 * minute });
  expect(time.current).toBe(6);
  // The next day resets today's minutes, while the completed day still counts.
  expect(evaluate({ earlier })[0]).toMatchObject({ current: 0, frequencyMet: 1, weeksMet: 1 });
  expect(words).toMatchObject({ current: 0, frequencyMet: 2 });
  expect(skill.current).toBe(0);
  const restored = { earlier, sessions: [session('one', 1), session('two', 2)],
    attempts: [answer('one', 'ball'), answer('two', 'ball')] };
  expect(evaluate(restored)[2]).toMatchObject({ current: 1, frequencyMet: 2 });
});

test('offline reports retain recent scores beyond the cap without double counting overlapping pages', async () => {
  const now = Date.now();
  const size = SESSIONS.MAX_PER_CHILD + 1;
  const sessions = Array.from({ length: size }, (_, i) => {
    const endedAt = now - (size - i) * minute;
    return session('recent-' + i, i, { endedAt, startedAt: endedAt - minute, stars: 1, correct: 1 });
  });
  const attempts = sessions.map((s) => answer(s.clientId, 'ball', { at: s.endedAt - 1, heard: 'private' }));
  await mergeSyncedSessions('kid', sessions, attempts);
  await mergeSyncedSessions('kid', sessions, attempts);
  const history = await getPracticeHistory('kid');
  expect(history.reportArchive).toHaveLength(1);
  expect(JSON.stringify(history)).not.toContain('private');
  for (const periodDays of [7, 14, 30]) {
    const data = { childId: 'kid', ...history, periodDays, now };
    const offline = buildWeeklyReport(data);
    expect(offline).toMatchObject({ sessionsCount: size, minutes: size, starsEarned: size,
      matched: size, scored: size, independent: size, accuracyPercent: 100 });
    const online = buildWeeklyReport({ ...data, sessions: [...history.sessions, ...sessions], attempts });
    expect(online.practice).toEqual(offline.practice);
  }
});

test('weekly deadlines follow the saved local midnight, including both weeks and excluding late games', () => {
  const twoWeeks = { ...plan, weeks: 2 };
  const time = { ...goals[0], plan: twoWeeks };
  const due = Date.UTC(2026, 10, 14, 19);
  expect(deadline(twoWeeks)).toBe(due);
  const first = session('one', 5, { startedAt: start });
  const last = session('two', 0, { startedAt: due - 6 * minute, endedAt: due - 1 });
  const late = session('late', 0, { startedAt: due - 6 * minute, endedAt: due });
  const check = (sessions) => evaluate({ goals: [time], sessions, now: due, tzOffsetMinutes: -420 })[0];
  expect(check([first, last])).toMatchObject({ status: 'completed', weeksMet: 2 });
  expect(check([first, late])).toMatchObject({ status: 'expired', weeksMet: 1 });
  expect(check([last])).toMatchObject({ status: 'expired', missedWeek: true });
});

test('closing freezes progress, and renewal starts a fresh period without deleting history', () => {
  const sessions = [session('one', 1), session('two', 3)];
  const attempts = [answer('one', 'ball'), answer('two', 'ball')];
  const closed = changeLifecycle(goals[2], 'close', start + 2 * minute);
  const renewed = changeLifecycle(closed, 'renew', start + 4 * minute);
  const results = evaluate({ sessions, attempts, goals: [closed, renewed, goals[2]] });
  expect(results[0]).toMatchObject({ status: 'closed', frequencyMet: 1 });
  expect(results[1]).toMatchObject({ status: 'active', frequencyMet: 0 });
  expect(results[2]).toMatchObject({ status: 'completed', frequencyMet: 2 });
});

test('saving acknowledges only the reviewed screening, including a score of zero', () => {
  const screening = { baselineId: 'first', baselineScore: 0, responses: [] };
  const draft = createDraft(goals, screening, 5, {}, start + minute);
  expect(draft.review).toBe(true);
  expect(needsGoalReview(goals, screening)).toBe(true);
  const saved = finalizeGoals(draft, start + 2 * minute);
  expect(needsGoalReview(saved, screening)).toBe(false);
  expect(needsGoalReview(saved, { ...screening, baselineId: 'second' })).toBe(true);
  expect(saved.map((g) => g.plan.start)).toEqual([start, start, start]);
});

test('a late remote restore cannot replace an edit made while the request was pending', async () => {
  const edit = saveGoals('kid', goals, { expected: null });
  const restore = saveGoals('kid', [{ id: 'old', type: 'weekly_words', target: 12 }], { expected: null });
  await edit;
  await expect(restore).rejects.toMatchObject({ code: 'stale' });
  expect(await getGoals('kid')).toEqual(goals);
});

test('a repeated restore beyond the history limit retains the original mastery evidence only once', async () => {
  await saveGoals('kid', goals);
  const sessions = Array.from({ length: SESSIONS.MAX_PER_CHILD + 2 }, (_, i) => session('s' + i, i + 1));
  const attempts = [answer('s0', 'ball', { heard: 'private text' }), answer('s1', 'ball')];
  await mergeSyncedSessions('kid', sessions, attempts);
  await mergeSyncedSessions('kid', sessions, attempts);
  const history = await getPracticeHistory('kid');
  expect(history.sessions).toHaveLength(SESSIONS.MAX_PER_CHILD);
  expect(history.earlier).toHaveLength(2);
  expect(JSON.stringify(history)).not.toContain('private text');
  expect(evaluate(history)[2]).toMatchObject({ status: 'completed', frequencyMet: 2, current: 1 });
});
