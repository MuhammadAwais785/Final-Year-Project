import React, { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import HoldToExitButton from '../src/components/HoldToExitButton';
import StarCounter from '../src/components/StarCounter';
import { ChildProfileProvider, useChildProfile } from '../test-utils/childProfile';
import { getHelperMode, setHelperMode } from '../src/modules/m03_games/helperStore';
import { readLevel } from '../src/modules/m06_difficulty/nextDifficulty';
import PromptCard from '../src/modules/m03_games/PromptCard';
import ObjectNamingScreen from '../src/modules/m03_games/ObjectNamingScreen';
import { createMockRecognizer } from '../test-utils/mockRecognizer';

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = {};
  return { getItem: jest.fn(async (k) => (k in store ? store[k] : null)), setItem: jest.fn(async (k, v) => { store[k] = v; }), removeItem: jest.fn(async (k) => { delete store[k]; }) };
});

const { act } = ReactTestRenderer;
let tree;
function WithChild({ children }) {
  const { child, setChild } = useChildProfile();
  useEffect(() => setChild({ _id: 'c1', name: 'Ali', language: 'en' }), [setChild]);
  return child ? children : null;
}
const helperOn = (on) => ({ getHelperMode: jest.fn(async () => on) });
async function render(script, helper, sessions = { saveSession: jest.fn(async () => ({})) }) {
  await act(async () => {
    tree = ReactTestRenderer.create(<ChildProfileProvider><WithChild>
      <ObjectNamingScreen recognizer={createMockRecognizer({ script })} itemIds={['cat', 'dog']} roundSize={2} helper={helper} sessions={sessions}
        rewards={{ addStars: jest.fn(async () => ({})) }} />
    </WithChild></ChildProfileProvider>);
  });
  return sessions;
}
const wait = () => act(async () => { await jest.advanceTimersByTimeAsync(1500); });
const helperButton = () => tree.root.findAll((n) => n.props.testID === 'helper-right' && typeof n.type === 'string');
const press = (testID) => act(async () => tree.root.findByProps({ testID }).props.onPress());
beforeEach(() => { jest.useFakeTimers(); jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false); });
afterEach(async () => { if (tree) await act(async () => tree.unmount()); tree = null; jest.restoreAllMocks(); jest.useRealTimers(); });

test('the setting is per child, off by default, and a damaged record is off', async () => {
  expect(await getHelperMode('c1')).toBe(false);
  await setHelperMode('c1', true);
  expect(await getHelperMode('c1')).toBe(true);
  expect(await getHelperMode('c2')).toBe(false);
  expect(await getHelperMode(undefined)).toBe(false);
});

test('helper mode on: an unclear answer shows the grown-up button; holding it counts the word, recorded as judged by the parent', async () => {
  const sessions = await render(['inconclusive', 'recognized'], helperOn(true));
  await wait();
  expect(helperButton()).toHaveLength(1);
  const button = tree.root.findAllByType(HoldToExitButton).find((b) => b.props.label === 'Grown-ups: hold if it was right');
  await act(async () => button.props.onExit());
  expect(tree.root.findByType(StarCounter).props.count).toBe(2);
  expect(helperButton()).toHaveLength(0);
  await press('next');
  await wait();
  await press('next');
  await act(async () => {});
  const saved = sessions.saveSession.mock.calls[0][1].round.attemptLog;
  expect(saved.filter((a) => a.judgedBy === 'parent')).toHaveLength(1);
  expect(saved.find((a) => a.judgedBy === 'parent')).toMatchObject({ status: 'recognized', score: null });
});

test('one wrong word is not enough for the button; a second miss in a row is', async () => {
  await render(['incorrect', 'incorrect'], helperOn(true));
  await wait();
  expect(helperButton()).toHaveLength(0);
  await press('listen-button');
  await wait();
  expect(helperButton()).toHaveLength(1);
});

test('helper mode off: never a grown-up button', async () => {
  await render(['inconclusive', 'incorrect', 'incorrect'], helperOn(false));
  await wait();
  expect(helperButton()).toHaveLength(0);
  await press('listen-button');
  await wait();
  await press('listen-button');
  await wait();
  expect(helperButton()).toHaveLength(0);
});

test('missed words of the last round come back into the new round (FR-17)', async () => {
  const sessions = {
    saveSession: jest.fn(async () => ({})),
    getPracticeHistory: jest.fn(async () => ({
      sessions: [{ childId: 'c1', clientId: 's1', activity: 'object_naming' }],
      attempts: [{ sessionClientId: 's1', promptId: 'sun', status: 'incorrect' },
        { sessionClientId: 's1', promptId: 'egg', status: 'no_response' }],
    })),
  };
  const levelPlan = await readLevel(sessions.getPracticeHistory, { _id: 'c1' }, 'object_naming');
  const shown = [];
  await act(async () => {
    tree = ReactTestRenderer.create(<ChildProfileProvider><WithChild>
      <ObjectNamingScreen recognizer={createMockRecognizer({ script: Array(6).fill('recognized') })} roundSize={6} levelPlan={levelPlan} helper={helperOn(false)} sessions={sessions} rewards={{ addStars: jest.fn(async () => ({})) }} />
    </WithChild></ChildProfileProvider>);
  });
  const card = () => tree.root.findByType(PromptCard).props.item.id;
  for (let i = 0; i < 6; i++) {
    shown.push(card());
    await wait();
    await press('next');
  }
  expect(shown).toEqual(expect.arrayContaining(['sun', 'egg']));
  expect(new Set(shown).size).toBe(6);
});
