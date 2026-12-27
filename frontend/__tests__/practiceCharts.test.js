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
  const dashboard = computeDashboardStats({ sessions, now });
  const { practice } = buildWeeklyReport({ sessions, now });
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
  const { practice } = practicePeriod(sessions, 7, now);
  await render(<PracticeChart practice={practice} language="en" />);
  await measure('practice-bars');
  expect(get('practice-point').children).toBe('25 Nov · 1 session');
  expect(get('next-point').disabled).toBe(true);
  await press('metric-minutes');
  expect(get('practice-point').children).toBe('25 Nov · 30 sec');
  await tap('practice-bars', 155);
  expect(get('practice-point').children).toBe('23 Nov · 5 min');
  await press('metric-correct');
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
  const missed = practicePeriod([session('a', now, 1, 0, 2)], 7, now).practice;
  await act(async () => tree.update(<AnswerChart practice={missed} language="en" breakdown />));
  expect(get('accuracy-percent').children).toBe('0%');
  expect(texts()).toContain('0/2 (0%)');
  expect(texts()).not.toContain('0/0 (0%)');
});

test('a small time value stays visible and scales always start at zero', () => {
  expect(chartScale(0.32, 'minutes').ticks).toEqual([0, 0.25, 0.5]);
  expect(chartScale(0, 'sessions').ceiling).toBeGreaterThan(0);
  expect(chartScale(23, 'correct').ticks).toEqual([0, 8, 16, 24]);
});
