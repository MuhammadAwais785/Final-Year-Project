import React from 'react';
import { Text, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { fetchReports } from '../src/api/reports';
import { useChildProfile } from '../src/context/ChildProfileContext';
import { saveConsent } from '../src/modules/m01_onboarding/consentStore';
import { ParentPortalView } from '../src/modules/m01_onboarding/ParentPortalScreen';
import GameLevels from '../src/modules/m09_dashboard/GameLevels';
import { CurrentGoals } from '../src/modules/m09_dashboard/ProgressSections';
import DashboardScreen from '../src/modules/m09_dashboard/DashboardScreen';

jest.mock('../src/context/ChildProfileContext', () => ({ useChildProfile: jest.fn() }));
jest.mock('../src/api/reports', () => ({ fetchReports: jest.fn() }));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ default: jest.fn() }));

const ali = { _id: 'a', name: 'Ali', age: 5, language: 'en' };
const sana = { _id: 'b', name: 'ثنا', age: 4, language: 'ur' };
const now = Date.now();
const session = { childId: 'a', clientId: 'one', activity: 'object_naming', correct: 2,
  practiced: 3, stars: 4, startedAt: now - 120000, endedAt: now };

let tree;
let storage;
const render = async (ui) => {
  await act(async () => {
    if (tree) tree.update(ui);
    else tree = ReactTestRenderer.create(ui);
  });
};
const byId = (testID) => tree.root.findByProps({ testID });
const press = async (id) => act(async () => { byId(id).props.onPress(); });
const texts = () => tree.root.findAllByType(Text).map((n) => n.props.children);
const absent = (testID) => expect(tree.root.findAllByProps({ testID })).toHaveLength(0);

beforeEach(() => {
  jest.clearAllMocks();
  useWindowDimensions.mockReturnValue({ width: 360, height: 800, fontScale: 1 });
  useChildProfile.mockReturnValue({ child: ali });
  storage = {
    '@silent_screen/sessions/a': {
      sessions: [session], attempts: [
        { sessionClientId: 'one', promptId: 'apple', status: 'recognized', score: 90, hintLevel: 1, at: now },
        { sessionClientId: 'one', promptId: 'car', status: 'recognized', score: 90, hintLevel: 0, at: now },
      ],
    },
    '@silent_screen/rewards/a': { totalStars: 24 },
    '@silent_screen/goals/a': [
      { id: 'g1', type: 'weekly_words', target: 5 },
      { id: 'g2', type: 'daily_minutes', target: 10 },
      { id: 'g3', type: 'skill', skill: 'naming_animals' },
    ],
  };
  AsyncStorage.getItem.mockImplementation(async (key) => JSON.stringify(storage[key] || null));
  fetchReports.mockResolvedValue({ data: { sessions: [] } });
});

afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = null;
});

test('first visit offers profile creation and account actions without inactive tools', async () => {
  const onNavigate = jest.fn();
  await render(<ParentPortalView language="en" profiles={[]} onNavigate={onNavigate} />);
  absent('nav-dashboard');
  absent('nav-consent');
  await press('nav-add-child');
  await press('nav-account');
  expect(onNavigate.mock.calls).toEqual([['ChildProfile'], ['AccountSettings']]);
});

test('a just-created child stays visible while profiles refresh, with all parent shortcuts', async () => {
  const onSelect = jest.fn();
  const onNavigate = jest.fn();
  const onLanguageChange = jest.fn();
  useWindowDimensions.mockReturnValue({ width: 320, height: 700, fontScale: 1.45 });
  await render(<ParentPortalView language="ur" profiles={[ali]} child={sana} onSelect={onSelect}
    onNavigate={onNavigate} onLanguageChange={onLanguageChange} />);
  expect(byId('option-b').props.accessibilityState.selected).toBe(true);
  expect(texts()).toContain('ثنا');
  expect(texts()).toContain('پیش رفت کی رپورٹس');
  await press('option-a');
  expect(onSelect).toHaveBeenCalledWith(ali);
  await press('lang-en');
  expect(onLanguageChange).toHaveBeenCalledWith('en');
  const routes = { dashboard: 'Dashboard', reports: 'Reports', goals: 'Goals', baseline: 'Baseline',
    consent: 'Consent', avatar: 'AvatarSettings' };
  for (const [id, route] of Object.entries(routes)) {
    await press(`nav-${id}`);
    expect(onNavigate).toHaveBeenLastCalledWith(route);
  }
});

test('offline dashboard uses translated local results without requesting a report', async () => {
  const openReports = jest.fn();
  await render(<DashboardScreen offline language="ur" onOpenReports={openReports} />);
  expect(fetchReports).not.toHaveBeenCalled();
  expect(texts()).toContain('سیب');
  expect(texts()).toContain('جانوروں کے نام');
  expect(texts()).toContain(24);
  expect(texts()).toContainEqual(expect.stringContaining('اس فون پر محفوظ'));
  const bars = (section) => tree.root.findByType(section)
    .findAll((n) => n.type === 'View' && n.props.accessibilityRole === 'progressbar');
  expect(bars(CurrentGoals).map((n) => n.props.accessibilityValue.now)).toEqual([40, 20]);
  const levels = bars(GameLevels);
  expect(levels).toHaveLength(3);
  for (const bar of levels) {
    expect(bar.props.accessibilityLabel).toMatch(/[\u0600-\u06FF]/);
    expect(bar.props.accessibilityValue).toMatchObject({ min: 0, now: 0 });
    expect(bar.props.accessibilityValue.max).toBeGreaterThan(0);
  }
  await press('open-reports');
  expect(openReports).toHaveBeenCalledTimes(1);
});

test('recent games distinguish partial rounds from credited rewards in both languages', async () => {
  storage['@silent_screen/sessions/a'].sessions = [{ ...session, partial: true }];
  await render(<DashboardScreen offline language="en" />);
  expect(texts()).toContain('3 practised · 2 accepted in game · Incomplete');
  await render(<DashboardScreen offline language="ur" />);
  expect(texts()).toContain('3 کی مشق · کھیل میں 2 منظور · نامکمل');
});

test('no active child means no reads and no fabricated zero results', async () => {
  useChildProfile.mockReturnValue({ child: null });
  await render(<DashboardScreen />);
  expect(fetchReports).not.toHaveBeenCalled();
  expect(AsyncStorage.getItem).not.toHaveBeenCalled();
  expect(texts()).not.toContain(0);
  absent('open-reports');
});

test('an empty phone waits for the first report before showing empty results', async () => {
  storage = {};
  let finish;
  fetchReports.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  await render(<DashboardScreen />);
  expect(texts()).toContain('Loading progress…');
  expect(texts()).not.toContain(0);
  await act(async () => finish({ data: { sessions: [session] } }));
  expect(texts()).toContain('3 practised · 2 accepted in game · 4 stars');
  expect(texts()).not.toContain('Loading progress…');
});

test('slow cloud refresh leaves local progress available and merges only the selected child once', async () => {
  let finish;
  fetchReports.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  await render(<DashboardScreen />);
  expect(texts()).toContain('Checking for updates…');
  expect(texts()).toContain('2 / 5');
  await act(async () => {
    finish({ data: {
      sessions: [{ ...session, correct: 1 }, { ...session, clientId: 'two' },
        { ...session, clientId: 'three', childId: 'b' }],
      attempts: [
        { sessionClientId: 'two', promptId: 'apple', status: 'recognized', score: 90, hintLevel: 0, at: now },
        { sessionClientId: 'two', promptId: 'ball', status: 'recognized', score: 90, hintLevel: 0, at: now },
        { sessionClientId: 'three', promptId: 'mango', status: 'recognized', score: 90, hintLevel: 1, at: now },
      ],
    } });
  });
  expect(texts()).toContain('3 / 5'); // apple appeared on both devices
  expect(texts()).not.toContain('mango');
  expect(texts()).not.toContain('Checking for updates…');
});

const cameraConsent = { childId: 'a', version: 1, audioLocalAllowed: true, cameraAllowed: true,
  derivedSyncAllowed: false, attentionMode: 'sync', updatedAt: new Date(now).toISOString() };
const segment = { childId: 'a', clientId: 'local', consentVersion: 1, at: now,
  monitoredMs: 60000, reliableMs: 50000, turns: 1, waves: 1, pauses: 0 };

test('attention bars merge by child and segment, with the same data for daily and weekly views', async () => {
  storage['@silent_screen/consent/a'] = cameraConsent;
  storage['@silent_screen/attention/a'] = [segment];
  fetchReports.mockResolvedValueOnce({ data: { sessions: [], attentionSummaries: [
    { ...segment, turns: 15 }, { ...segment, clientId: 'remote', turns: 2 },
    { ...segment, childId: 'b', clientId: 'other' }, { ...segment, clientId: 'bad', reliableMs: 90000 },
  ] } });
  await render(<DashboardScreen />);
  expect(fetchReports).toHaveBeenCalledWith('a', { attention: true, insights: false });
  const insights = () => byId('attention-insights');
  const labels = () => insights().findAllByType(Text).map((n) => n.props.children);
  const bars = () => insights().findAll((n) => n.type === 'View' &&
    n.props.accessibilityLabel?.includes('Camera time'));
  expect(labels()).toContain('3');
  expect(bars()).toHaveLength(7);
  const tabs = insights().findAll((n) => n.props.accessibilityRole === 'tab' && n.props.onPress);
  await act(async () => tabs[1].props.onPress());
  expect(bars()).toHaveLength(4);
  expect(labels()).toContain('3');
  expect(fetchReports).toHaveBeenCalledTimes(1);
});

test('a late cloud response cannot restore disabled insights on an open dashboard', async () => {
  storage['@silent_screen/consent/a'] = cameraConsent;
  storage['@silent_screen/attention/a'] = [segment];
  AsyncStorage.setItem.mockImplementation(async (key, value) => { storage[key] = JSON.parse(value); });
  let finish;
  fetchReports.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  await render(<DashboardScreen />);
  expect(texts()).toContain('Head turns');
  await act(async () => { await saveConsent('a', { ...cameraConsent, attentionMode: 'off' }); });
  expect(fetchReports).toHaveBeenLastCalledWith('a', { attention: false, insights: false });
  await act(async () => finish({ data: { sessions: [], attentionSummaries: [segment] } }));
  expect(texts()).not.toContain('Head turns');
  expect(texts()).toContainEqual(expect.stringContaining('turn on Save attention insights'));
});

test('late report and previous name never replace the selected child', async () => {
  let finish;
  fetchReports.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  await render(<DashboardScreen />);
  expect(texts()).toContain('Ali');
  useChildProfile.mockReturnValue({ child: sana });
  await render(<DashboardScreen offline />);
  expect(texts()).toContain('ثنا');
  await act(async () => finish({ data: { sessions: [session] } }));
  expect(texts()).not.toContain('Ali');
  expect(texts()).not.toContain(24);
  expect(texts()).not.toContain('2 / 5');
});

test('local and network errors give distinct feedback and retry recovers', async () => {
  AsyncStorage.getItem.mockRejectedValueOnce(new Error('storage'));
  fetchReports.mockRejectedValueOnce(new Error('network'));
  await render(<DashboardScreen />);
  expect(texts()).toContain('Couldn’t read progress from this phone.');
  expect(texts()).not.toContain(0);
  await press('retry-dashboard');
  expect(texts()).toContain('2 / 5');
  expect(texts()).toContainEqual(expect.stringContaining('Showing data saved'));
  await press('retry-dashboard');
  absent('retry-dashboard');
  expect(fetchReports).toHaveBeenCalledTimes(2);
});

test('the offline dashboard shows only the current child’s baseline and opens the detailed results', async () => {
  const open = jest.fn();
  storage['@silent_screen/baseline/a/completed'] = [
    { baselineId: 'old', childId: 'a', checklistVersion: 'v1', status: 'complete', completedAt: '2026-09-01', baselineScore: 40 },
    { baselineId: 'new', childId: 'a', checklistVersion: 'v1', status: 'complete', completedAt: '2026-10-01', baselineScore: 70 },
  ];
  await render(<DashboardScreen offline onOpenBaseline={open} />);
  expect(texts()).toEqual(expect.arrayContaining(['40%', '70%', '30 percentage points higher']));
  await press('open-baseline-results');
  expect(open).toHaveBeenCalledTimes(1);
  useChildProfile.mockReturnValue({ child: sana });
  await render(<DashboardScreen offline onOpenBaseline={open} />);
  absent('open-baseline-results');
  expect(texts()).not.toContain('70%');
});
