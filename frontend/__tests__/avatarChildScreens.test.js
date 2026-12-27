import React, { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { ChildProfileProvider, useChildProfile } from '../test-utils/childProfile';
import { clearAvatarCache, saveAvatar } from '../src/modules/m02_avatar/avatarStore';
import DoctorAvatar from '../src/modules/m02_avatar/DoctorAvatar';
import { useAvatar } from '../src/modules/m02_avatar/useAvatar';
import ChildHomeScreen from '../src/modules/m03_games/ChildHomeScreen';
import CalmingBreakScreen from '../src/modules/m07_intervention/CalmingBreakScreen';
import RoundSummary from '../src/modules/m03_games/RoundSummary';
import { colors } from '../src/theme';

jest.mock('@react-native-async-storage/async-storage', () => {
  let data = {};
  return {
    getItem: jest.fn(async (k) => (k in data ? data[k] : null)),
    setItem: jest.fn(async (k, v) => { data[k] = v; }),
    removeItem: jest.fn(async (k) => { delete data[k]; }),
    clear: async () => { data = {}; },
  };
});
const AsyncStorage = require('@react-native-async-storage/async-storage');

const { act } = ReactTestRenderer;
function SetChild({ child }) {
  const { setChild } = useChildProfile();
  useEffect(() => setChild(child), [child, setChild]);
  return null;
}
const KID = { _id: 'kid', name: 'Ali', age: 5, language: 'en' };
const voice = { speakLine: async () => {}, stopSpeaking: async () => {} };

let tree;
async function render(element, child = KID) {
  await act(async () => { tree = ReactTestRenderer.create(<ChildProfileProvider><SetChild child={child} />{element}</ChildProfileProvider>); });
  return tree.root;
}
const backdrops = (root) => root.findAllByProps({ testID: 'avatar-backdrop' }).filter((n) => typeof n.type === 'string');
const tone = (node) => StyleSheet.flatten(node.props.style).backgroundColor;
const texts = (root) => root.findAllByType(Text).map((t) => [].concat(t.props.children).flat().join(''));

beforeEach(async () => {
  clearAvatarCache();
  await AsyncStorage.clear();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});
afterEach(async () => { if (tree) await act(async () => tree.unmount()); tree = null; jest.restoreAllMocks(); });

describe('Doctor look on child screens (UC-6, BR-9)', () => {
  test('an already mounted Doctor updates only after its own child saves a new look', async () => {
    const root = await render(<ChildHomeScreen voice={voice} />);
    const appearance = { outfit: 'green', cap: true, glasses: true, stethoscope: false };
    const value = { name: null, background: 'none', appearance };
    await act(async () => { await saveAvatar('other', value); });
    expect(root.findByType(DoctorAvatar).props.appearance).toBeUndefined();
    await act(async () => { await saveAvatar('kid', value); });
    expect(root.findByType(DoctorAvatar).props.appearance).toEqual(appearance);
  });

  test('DoctorAvatar keeps its plain look without a name or background', async () => {
    const root = await render(<DoctorAvatar />);
    expect(backdrops(root)).toHaveLength(0);
    expect(texts(root)).toEqual([]);
  });

  test('DoctorAvatar draws no backdrop for none', async () => {
    const root = await render(<DoctorAvatar background="none" />);
    expect(backdrops(root)).toHaveLength(0);
  });

  test('DoctorAvatar ignores a background that is not a tone', async () => {
    const root = await render(<DoctorAvatar background="primary" />);
    expect(backdrops(root)).toHaveLength(0);
  });

  test('child home without a saved avatar: no backdrop and no name', async () => {
    const root = await render(<ChildHomeScreen voice={voice} />);
    expect(backdrops(root)).toHaveLength(0);
    expect(root.findAllByProps({ testID: 'avatar-name' })).toHaveLength(0);
    expect(texts(root)).not.toContain('Doctor');
  });

  test('child home with a saved avatar shows its colour and name', async () => {
    await saveAvatar('kid', { name: 'Sunny', background: 'peach' });
    const root = await render(<ChildHomeScreen voice={voice} now={() => new Date(2026, 11, 27, 14).getTime()} />);
    expect(tone(backdrops(root)[0])).toBe(colors.peach);
    expect(texts(root)).toContain('Sunny');
    expect(texts(root)).toContain("Good afternoon, Ali! Let's play!"); // child's name, independent of the Doctor's
  });

  test('Urdu child home shows no name until one is saved', async () => {
    const root = await render(<ChildHomeScreen voice={voice} />, { ...KID, language: 'ur' });
    expect(root.findAllByProps({ testID: 'avatar-name' })).toHaveLength(0);
  });

  test('a second mount shows the saved tone on its first render', async () => {
    await saveAvatar('kid', { name: 'Sunny', background: 'peach' });
    const renders = [];
    const Probe = () => { renders.push(useAvatar('kid')); return null; };
    await render(<Probe />);
    await act(async () => tree.unmount());
    renders.length = 0;
    await render(<Probe />);
    expect(renders[0]).toEqual({ name: 'Sunny', background: 'peach' });
  });

  test('the calming break uses the saved background', async () => {
    await saveAvatar('kid', { name: 'Sunny', background: 'mint' });
    const root = await render(<CalmingBreakScreen voice={voice} />);
    expect(tone(backdrops(root)[0])).toBe(colors.mint);
  });

  test('the round summary renders with and without a provider', async () => {
    const summary = { stars: 3, correct: 2, practiced: 3 };
    await saveAvatar('kid', { name: null, background: 'peach' });
    await render(<RoundSummary summary={summary} language="en" voice={voice} />);
    expect(backdrops(tree.root)).toHaveLength(1);
    await act(async () => tree.unmount());
    await act(async () => { tree = ReactTestRenderer.create(<RoundSummary summary={summary} language="en" voice={voice} />); });
    expect(backdrops(tree.root)).toHaveLength(0); // no child, so the default: no backdrop
  });

  test('a late initial read cannot undo a live edit', async () => {
    let publish;
    let finish;
    let seen;
    const store = {
      subscribeAvatar: (id, update) => { publish = update; },
      getAvatar: () => new Promise((resolve) => { finish = resolve; }),
    };
    function Probe() {
      seen = useAvatar('kid', store);
      return null;
    }
    await render(<Probe />);
    const saved = { name: 'Sunny', background: 'sky' };
    await act(async () => publish(saved));
    await act(async () => finish({ name: null, background: 'none' }));
    expect(seen).toEqual(saved);
  });

  test('useAvatar reads from an injected store and falls back to the default on failure', async () => {
    let seen;
    const Probe = ({ store }) => { seen = useAvatar('kid', store); return null; };
    await render(<Probe store={{ getAvatar: async () => ({ name: 'Zed', background: 'lavender' }) }} />);
    expect(seen).toEqual({ name: 'Zed', background: 'lavender' });
    await act(async () => tree.unmount());
    await render(<Probe store={{ getAvatar: async () => { throw new Error('x'); } }} />);
    expect(seen).toEqual({ name: null, background: 'none' });
  });
});
