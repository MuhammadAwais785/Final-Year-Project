import { DAY_MS } from '../../backend/src/shared/goalPolicy';
import { learningHistory, soundAccuracy, vocabularyEvents, vocabularyTrend } from '../../backend/src/shared/learningHistory';
import { canUseMood, moodTimeline } from '../../backend/src/shared/moodPolicy';
import { goalBadges } from '../src/modules/m01_onboarding/goalRules';
import { activityStats } from '../src/modules/m09_dashboard/activityStats';
import { buildWeeklyReport } from '../src/modules/m10_reports/weeklyReport';

const now = Date.UTC(2026, 11, 28, 12);
const childId = 'a';
function session(clientId, days, extra) {
  const endedAt = now - days * DAY_MS;
  return { childId, clientId, activity: 'object_naming', practiceLanguage: 'en', level: 1,
    startedAt: endedAt - 70000, pausedMs: 10000, endedAt, practiced: 1, partial: false, stars: 1, ...extra };
}
function attempt(s, promptId, extra) {
  return { sessionClientId: s.clientId, at: s.endedAt, promptId,
    status: 'recognized', score: 85, hintLevel: 0, ...extra };
}

test('archived first mastery survives a filter, a replay, a different game and a second profile', () => {
  const old = session('old', 60);
  const reportArchive = learningHistory({ childId, sessions: [old], now, attempts: [attempt(old, 'cat')] });
  const repeat = session('repeat', 2, { activity: 'sound_imitation' });
  const fresh = session('fresh', 1);
  const other = session('other', 3, { childId: 'b' });
  const rows = { childId, now, reportArchive, sessions: [fresh, repeat, fresh, other],
    attempts: [attempt(repeat, 'word_cat'), attempt(fresh, 'dog', { hintLevel: 1 }), attempt(other, 'ball')] };
  const events = vocabularyEvents(learningHistory(rows));
  expect(vocabularyTrend(events, { now, days: 30, skill: 'sounds' }).learned).toBe(0);
  expect(vocabularyTrend(events, { now, days: 30 })).toMatchObject({ total: 2, learned: 1, practiced: 2 });
  expect(buildWeeklyReport(rows).newWords).toBe(1);
});

test('direct sound accuracy separates languages, retries and parent judgements', () => {
  const sessions = ['en', 'ur', undefined].map((practiceLanguage, i) =>
    session('s' + i, i, { activity: 'sound_imitation', practiceLanguage }));
  const attempts = [attempt(sessions[0], 'ba'), attempt(sessions[0], 'ba', {
    at: now - 1000, status: 'incorrect', score: 0,
  }), attempt(sessions[1], 'ba-ba', { status: 'incorrect', score: 0 }),
  attempt(sessions[2], 'ba', { judgedBy: 'parent' })];
  const events = vocabularyEvents(learningHistory({ childId, sessions, attempts, now }));
  expect(soundAccuracy(events, 0, now)).toEqual(expect.arrayContaining([
    expect.objectContaining({ language: 'en', matched: 1, scored: 1 }),
    expect.objectContaining({ language: 'ur', matched: 0, scored: 1 }),
  ]));
  expect(soundAccuracy(events, 0, now)).toHaveLength(2);
  expect(vocabularyTrend(events, { now, days: 7 }).learned).toBe(0);
});

test('completed lesson log excludes unfinished play and keeps unknown durations separate', () => {
  const history = [session('one', 0), session('two', 0, { partial: true })];
  const receipts = [{ clientId: 'p', childId, mode: 'blow_balloon', endedAt: now, stars: 6, turns: 3 }];
  const data = activityStats({ history, receipts, now }, 30, 'all');
  expect(data.total).toBe(120000);
  expect(data.completed.map((row) => row.key)).toEqual(['speech-one', 'play-p']);
  expect(data.games).toContainEqual(['blow_balloon', null]);
});

test('only monitored sessions contribute to percentages, even across repeated pages', () => {
  const history = [session('one', 1), session('two', 0)];
  const sample = { clientId: 'x', childId, sessionClientId: 'one', sampleCount: 4,
    mood: { happy: 2, confused: 1, frustrated: 1 } };
  const data = moodTimeline({ childId, history, start: 0, end: now,
    summaries: [sample, sample, { ...sample, clientId: 'other', childId: 'b' }],
    breaks: [{ childId, clientId: 'break', sessionClientId: 'one', triggerType: 'sustained_stress',
      recovery: 'persistent', startedAt: now - DAY_MS - 11000, endedAt: now - DAY_MS }] });
  expect(data.shares).toEqual({ happy: 50, confused: 25, frustrated: 25 });
  expect(data.monitored).toBe(1);
  expect(data.rows[0].shares).toBeNull();
  expect(data.rows[1]).toMatchObject({ counts: sample.mood, alert: true, elevated: true });
  expect(canUseMood({ audioLocalAllowed: true, cameraAllowed: true, derivedSyncAllowed: false })).toBe(false);
});

test('a closed goal keeps its first badge date and a renewal has its own schedule', () => {
  const goal = { type: 'weekly_words', id: 'words', target: 1,
    plan: { start: now - 4 * DAY_MS, weeks: 1, frequency: 2, offset: 0, closedAt: now - DAY_MS } };
  const renewed = { ...goal, plan: { ...goal.plan, start: now, closedAt: undefined } };
  const sessions = [session('one', 3), session('two', 2), session('three', 1)];
  const history = learningHistory({ childId, sessions, attempts: sessions.map((s) => attempt(s, 'cat')), now });
  expect(goalBadges([goal], history.slice(0, 1), now)).toEqual([]);
  const badges = goalBadges([goal, goal, renewed], history, now);
  expect(badges).toHaveLength(1);
  expect(badges[0].at).toBe(sessions[1].endedAt);
});
