import React, { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import GameTile from '../src/components/GameTile';
import HoldToExitButton from '../src/components/HoldToExitButton';
import SpeechBubble from '../src/components/SpeechBubble';
import { ChildProfileProvider, useChildProfile } from '../test-utils/childProfile';
import ChildHomeScreen from '../src/modules/m03_games/ChildHomeScreen';
import { REST } from '../src/modules/m03_games/homeText';
import { minutesPlayedToday, needsRest } from '../src/modules/m03_games/playLimit';
import { GOALS, PLAY_LIMIT } from '../src/utils/constants';

const MIN = 60 * 1000;
const NOW = new Date(2026, 11, 19, 15, 0).getTime();
const round = (startedAt, minutes) => ({ startedAt, endedAt: startedAt + minutes * MIN });
const rounds = (n, minutes) => Array.from({ length: n }, (_, i) => round(NOW - (i + 1) * 12 * MIN, minutes));
const { act } = ReactTestRenderer;

describe('minutesPlayedToday', () => {
  test('adds only rounds started today', () => {
    expect(minutesPlayedToday([round(NOW - 60 * MIN, 4), round(NOW - 20 * MIN, 3), round(NOW - 24 * 60 * MIN, 9)], NOW)).toBe(7);
    expect(minutesPlayedToday([], NOW)).toBe(0);
    expect(minutesPlayedToday(undefined, NOW)).toBe(0);
  });
  test('a phone left open counts as one long round, and bad times count as zero', () => {
    expect(minutesPlayedToday([round(NOW - 180 * MIN, 170)], NOW)).toBe(PLAY_LIMIT.MAX_ROUND_MINUTES);
    expect(minutesPlayedToday([round(NOW, -5), { startedAt: NOW }], NOW)).toBe(0);
  });
  test('rest starts at the limit, and the limit never blocks a parent goal', () => {
    expect(needsRest(PLAY_LIMIT.DAILY_MINUTES - 0.1)).toBe(false);
    expect(needsRest(PLAY_LIMIT.DAILY_MINUTES)).toBe(true);
    expect(PLAY_LIMIT.DAILY_MINUTES).toBeGreaterThanOrEqual(GOALS.MINUTES_MAX);
  });
});

describe('rest message on the child home', () => {
  let tree;
  function SetChild({ child }) {
    const { setChild } = useChildProfile();
    useEffect(() => setChild(child), [child, setChild]);
    return null;
  }
  const now = () => NOW;
  const ui = (child, loadSessions, props) => <ChildProfileProvider>
    <SetChild child={child} /><ChildHomeScreen loadSessions={loadSessions} now={now} {...props} />
  </ChildProfileProvider>;
  const ALI = { _id: 'c1', name: 'Ali', language: 'en' };
  const SARA = { _id: 'c2', name: 'Sara', language: 'ur' };
  const show = (child, load, props) => act(async () => {
    if (tree) tree.update(ui(child, load, props));
    else tree = ReactTestRenderer.create(ui(child, load, props));
  });
  const tiles = () => tree.root.findAllByType(GameTile).length;
  const bubble = () => tree.root.findByType(SpeechBubble).props.text;
  const holds = () => tree.root.findAllByType(HoldToExitButton);

  beforeEach(() => jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false));
  afterEach(async () => { await act(async () => tree.unmount()); tree = null; jest.restoreAllMocks(); });

  test('games stay open below the limit', async () => {
    await show(ALI, async () => rounds(2, 10));
    expect(tiles()).toBe(4);
    expect(holds()).toHaveLength(1);
  });

  test('at the limit the games give way to a rest message, and exit still works', async () => {
    const onExit = jest.fn();
    await show(ALI, async () => rounds(3, 10), { onExit });
    expect(tiles()).toBe(0);
    expect(tree.root.findAllByProps({ testID: 'open-star-map' })).toHaveLength(0);
    expect(bubble()).toBe(REST.en);
    expect(holds().map((h) => h.props.label)).toEqual(['Grown-ups: hold for 10 more minutes', 'Grown-ups: hold to exit']);
    holds()[1].props.onExit();
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  test('a grown-up can add time, which then runs out again', async () => {
    let saved = rounds(3, 10);
    const load = async () => saved;
    await show(ALI, load, { levels: {} });
    await act(async () => holds()[0].props.onExit());
    expect(tiles()).toBe(4);
    saved = rounds(4, 10);
    await show(ALI, load, { levels: {} }); // back from a game
    expect(tiles()).toBe(0);
  });

  test("one child's play time never blocks another child", async () => {
    const load = async (id) => (id === 'c1' ? rounds(3, 10) : []);
    await show(ALI, load);
    expect(tiles()).toBe(0);
    await show(SARA, load);
    expect(tiles()).toBe(4);
  });

  test('Urdu rest message (BR-3), and unreadable storage leaves the games open', async () => {
    await show(SARA, async () => rounds(3, 10));
    expect(bubble()).toBe(REST.ur);
    await act(async () => tree.unmount());
    tree = null;
    await show(ALI, async () => { throw new Error('storage'); });
    expect(tiles()).toBe(4);
  });
});
