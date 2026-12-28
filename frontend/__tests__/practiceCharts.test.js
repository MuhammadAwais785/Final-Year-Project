import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import AnswerChart from '../src/modules/m09_dashboard/AnswerChart';
import PracticeChart from '../src/modules/m09_dashboard/PracticeChart';
import { accuracy, practicePeriod } from '../src/modules/m09_dashboard/practiceStats';
import { chartScale } from '../src/modules/m09_dashboard/TrendPlot';
import { computeDashboardStats } from '../src/modules/m09_dashboard/dashboardStats';
import { buildWeeklyReport } from '../src/modules/m10_reports/weeklyReport';

const now = new Date(2026, 10, 25, 16).getTime();
const day = 86400000;
function session(id, end, minutes, correct, practiced, activity = 'object_naming') {
  return { clientId: id, childId: 'a', activity, endedAt: end, startedAt: end - minutes * 60000,
    correct, practiced, stars: correct };
}

const sessions = [
  session('one', now - day * 2, 2, 1, 2),
  session('two', now - day * 2 + 3600000, 3, 2, 2),
  session('three', now, 0.5, 0, 1, 'colour_matching'),
  session('four', now - day * 10, 4, 3, 4),
  session('five', now - day * 20, 6, 2, 3),
];

const attempts = sessions.flatMap(({ clientId, practiced, correct, endedAt }) =>
  Array.from({ length: practiced }, (_, index) => ({
    sessionClientId: clientId, promptId: `item-${index}`, at: endedAt - practiced + index,
    status: index < correct ? 'recognized' : 'incorrect', score: index < correct ? 90 : 0,
  })));

let tree;
async function render(element) {
  await act(async () => { tree = ReactTestRenderer.create(element); });
}
afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = null;
});
const get = (testID) => tree.root.findByProps({ testID }).props;
const press = async (id) => act(async () => get(id).onPress());
const measure = async (id) => act(async () => get(id).onLayout({ nativeEvent: { layout: { width: 245 } } }));
const tap = async (id, locationX) => act(async () => get(id).onPress({ nativeEvent: { locationX } }));
const texts = () => tree.root.findAllByType(Text).map((node) => node.props.children);

test('both screens use the same session totals, date buckets and weighted answer accuracy', () => {
  const dashboard = computeDashboardStats({ sessions, attempts, now });
  const { practice } = buildWeeklyReport({ sessions, attempts, now });
  expect(practice).toEqual(dashboard.practice);
  expect(practice.sessions).toBe(3);
  expect(practice.activeDays).toBe(2);
  expect(practice.daily.map((point) => point.sessions)).toEqual([0, 0, 0, 0, 2, 0, 1]);
  expect(practice.daily[4].minutes).toBe(5);
  expect(accuracy(practice)).toBe(60);
  expect(practice.games.map(accuracy)).toEqual([75, 0, null]);
  expect(buildWeeklyReport({ sessions, periodDays: 14, now }).sessionsCount).toBe(4);
  expect(buildWeeklyReport({ sessions, periodDays: 30, now }).sessionsCount).toBe(5);
});

test('a partial game retains answer stars without adding completion gold', () => {
  const partial = { ...session('partial', now, 0.5, 2, 2), partial: true };
  const report = buildWeeklyReport({ sessions: [partial, sessions[0]], now });
  expect(report.correct).toBe(3);
  expect(report.starsEarned).toBe(sessions[0].stars + partial.stars);
  expect(report.practice.daily[6].stars).toBe(partial.stars);
});

test('keeps a partial first date in the chart and excludes future or out-of-window sessions', () => {
  const cutoff = now - day * 7;
  const { practice } = practicePeriod([
    session('on-boundary', cutoff, 2, 1, 2),
    session('outside', cutoff - 1, 2, 1, 2),
    session('future', now + 1, 2, 1, 2),
  ], 7, now);
  expect(practice.sessions).toBe(1);
  expect(practice.daily).toHaveLength(8);
  expect(practice.daily[0].sessions).toBe(1);
  expect(practice.daily.reduce((n, point) => n + point.correct, 0)).toBe(practice.correct);
});

test('bar chart supports metric switches, date taps, buttons and screen reader adjustments', async () => {
  const { practice } = practicePeriod(sessions, 7, now, [], { attempts });
  await render(<PracticeChart practice={practice} language="en" />);
  await measure('practice-bars');
  expect(get('practice-point').children).toBe('25 Nov · 1 session');
  expect(get('next-point').disabled).toBe(true);
  await press('metric-minutes');
  expect(get('practice-point').children).toBe('25 Nov · 30 sec');
  await tap('practice-bars', 155);
  expect(get('practice-point').children).toBe('23 Nov · 5 min');
  await press('metric-matched');
  expect(get('practice-point').children).toBe('23 Nov · 3 correct');
  await press('previous-point');
  expect(get('practice-point').children).toBe('22 Nov · 0 correct');
  await act(async () => get('practice-bars').onAccessibilityAction({ nativeEvent: { actionName: 'increment' } }));
  expect(get('practice-point').children).toBe('23 Nov · 3 correct');
});

test('a dense Urdu line chart mirrors date selection and clamps edge taps', async () => {
  const { practice } = practicePeriod(sessions, 30, now);
  await render(<PracticeChart practice={practice} language="ur" line />);
  await measure('practice-line');
  await tap('practice-line', 245);
  expect(get('previous-point').disabled).toBe(true);
  await tap('practice-line', 0);
  expect(get('next-point').disabled).toBe(true);
  expect(get('practice-point').children).toBe('25 نومبر · 1 سیشن');
  expect(get('practice-line').accessibilityRole).toBe('adjustable');
});

test('zero accuracy is valid and missing answers are unscored', async () => {
  const { practice } = practicePeriod([], 7, now);
  await render(<><AnswerChart practice={practice} language="en" breakdown />
    <PracticeChart practice={practice} language="en" line /></>);
  expect(texts()).toContain('No practice recorded for these dates.');
  expect(get('accuracy-percent').children).toBe('—');
  expect(texts()).not.toContain('0%');
  const misses = ['apple', 'ball'].map((promptId, at) => ({
    sessionClientId: 'a', promptId, at, status: 'incorrect', score: 0,
  }));
  const missed = practicePeriod([session('a', now, 1, 0, 2)], 7, now, [], { attempts: misses }).practice;
  await act(async () => tree.update(<AnswerChart practice={missed} language="en" breakdown />));
  expect(get('accuracy-percent').children).toBe('0%');
  expect(texts()).toContain('0/2 (0%)');
  expect(texts()).not.toContain('0/0 (0%)');
});

test('clarity, help and silence stay separate from accuracy in all reporting windows', async () => {
  const history = [session('a', now, 1, 5, 8)];
  const rows = [
    ['apple', 'incorrect', 0], ['apple', 'recognized', 100],
    ['ball', 'recognized', 85], ['cat', 'recognized', 70], ['dog', 'recognized', 100],
    ['hat', 'incorrect', 0], ['car', 'inconclusive', 0],
    ['cup', 'no_response', 0], ['shoe', 'recognized', null],
  ].map(([promptId, status, score], i) => ({ sessionClientId: 'a', promptId, status, score, hintLevel: 0, at: now - 50 + i }));
  for (const periodDays of [7, 14, 30]) {
    const report = buildWeeklyReport({ sessions: history, attempts: rows, periodDays, now });
    expect(report).toMatchObject({ practiced: 8, correct: 5, matched: 4, independent: 3, scored: 5, accuracyPercent: 80 });
  }
  const { practice } = computeDashboardStats({ sessions: history, attempts: rows, now });
  await render(<AnswerChart practice={practice} language="en" breakdown />);
  expect(texts()).toContain('4/5 (80%)');
  expect(texts()).toContain('3 questions counted as practice only.');
  expect(texts()).toContain('3 correct without help.');
});

test('scored partials appear separately and a later full answer supersedes the earlier partial', async () => {
  const rows = [
    { sessionClientId: 'a', promptId: 'ball', at: now - 3, status: 'partial', score: 50, hintLevel: 0 },
    { sessionClientId: 'a', promptId: 'milk', at: now - 2, status: 'partial', score: 50, hintLevel: 0 },
    { sessionClientId: 'a', promptId: 'milk', at: now - 1, status: 'recognized', score: 100, hintLevel: 0 },
  ];
  const report = buildWeeklyReport({ sessions: [session('a', now, 1, 1, 2)], now, attempts: [...rows, rows[0]] });
  expect(report).toMatchObject({ accuracyPercent: 50, scored: 2, matched: 1, partialMatches: 1, independent: 0 });
  expect(report.clarity.map((row) => row.score)).toEqual([100, 50, 50]);
  await render(<AnswerChart practice={report.practice} clarity={report.clarity} language="en" />);
  expect(texts()).toContain('1 scored answer was close.');
  expect(get('clarity-details').accessibilityState.expanded).toBe(false);
  await press('clarity-details');
  expect(get('clarity-details').accessibilityState.expanded).toBe(true);
  expect(texts()).toContain('Hide scores');
});

test('totals without attempt evidence retain practice and stars but yield no percentage', () => {
  const report = buildWeeklyReport({ sessions: [sessions[0]], now });
  expect(report).toMatchObject({ practiced: 2, starsEarned: 1, scored: 0, accuracyPercent: null });
});

test('a small time value stays visible and scales always start at zero', () => {
  expect(chartScale(0.32, 'minutes').ticks).toEqual([0, 0.25, 0.5]);
  expect(chartScale(0, 'sessions').ceiling).toBeGreaterThan(0);
  expect(chartScale(23, 'correct').ticks).toEqual([0, 8, 16, 24]);
});
