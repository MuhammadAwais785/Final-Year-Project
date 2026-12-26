import React, { useEffect } from 'react';
import { Image, StyleSheet, Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { ChildProfileProvider, useChildProfile } from '../src/context/ChildProfileContext';
import BaselinePicture from '../src/modules/m01_onboarding/BaselinePicture';
import { BASELINE_CHECKLIST } from '../src/modules/m01_onboarding/baselineChecklist';
import BaselineScreen from '../src/modules/m01_onboarding/BaselineScreen';
import { loadCompletedHistory, loadInProgress, loadLastCompleted, saveBaseline } from '../src/modules/m01_onboarding/baselineStore';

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

const CHECKLIST = {
  version: 't1',
  tasks: [
    { id: 'apple', icon: 'A', word: { en: 'apple', ur: 'سیب' } },
    { id: 'ball', icon: 'B', word: { en: 'ball', ur: 'گیند' } },
  ],
};
const NOW = Date.parse('2026-11-16T10:00:00Z');
const now = () => NOW;

function SetChild({ language = 'en' }) {
  const { setChild } = useChildProfile();
  useEffect(() => setChild({ _id: 'kid', name: 'Ali', language }), [language, setChild]);
  return null;
}

const mounted = [];
async function render(props = {}, language) {
  let tree;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(
      <ChildProfileProvider><SetChild language={language} /><BaselineScreen checklist={CHECKLIST} now={now} {...props} /></ChildProfileProvider>,
    );
  });
  mounted.push(tree);
  const root = tree.root;
  const press = (testID) => ReactTestRenderer.act(async () => root.findByProps({ testID }).props.onPress());
  const texts = () => root.findAllByType(Text).map((t) => [].concat(t.props.children).flat().join(''));
  return { root, press, texts };
}

beforeEach(() => AsyncStorage.clear());
afterEach(async () => {
  await ReactTestRenderer.act(async () => mounted.splice(0).forEach((tree) => tree.unmount()));
});

describe('BaselineScreen (FR-2)', () => {
  test('starts at task 1, attempt 1, 0%, showing the answer in English only', async () => {
    const { texts } = await render();
    expect(texts()).toEqual(expect.arrayContaining(['Task 1 of 2', 'Attempt 1 of 3', '0%', 'Ask child to name the object']));
    expect(texts()).toEqual(expect.arrayContaining(['Answer:', 'apple']));
    expect(texts()).not.toContain('سیب');
  });

  test('shows only the child-language word for an Urdu child', async () => {
    const { texts } = await render({}, 'ur');
    expect(texts()).toEqual(expect.arrayContaining(['Answer:', 'سیب']));
    expect(texts()).not.toContain('apple');
  });

  test('saves after every tap, so the check can resume', async () => {
    const { press, texts } = await render();
    await press('try-again');
    expect(texts()).toContain('Attempt 2 of 3');
    await press('said');
    expect(texts()).toEqual(expect.arrayContaining(['Task 2 of 2', '50%']));
    expect((await loadInProgress('kid')).responses).toEqual([{ taskId: 'apple', result: 'said', attempts: 2 }]);
  });

  test('"Save and continue later" saves and exits; reopening resumes the same task', async () => {
    const onExit = jest.fn();
    const first = await render({ onExit });
    await first.press('skip');
    await first.press('save-later');
    expect(onExit).toHaveBeenCalled();
    const again = await render();
    expect(again.texts()).toContain('Task 2 of 2');
  });

  test('finishing calls onComplete with a scored, completed baseline', async () => {
    const onComplete = jest.fn();
    const { press } = await render({ onComplete });
    await press('said');
    await press('skip');
    const result = onComplete.mock.calls[0][0];
    expect(result).toMatchObject({ status: 'complete', baselineScore: 100, checklistVersion: 't1' });
    expect((await loadLastCompleted('kid')).baselineId).toBe(result.baselineId);
    expect(await loadInProgress('kid')).toBeNull();
  });

  test('each standard task shows a different local illustration, in checklist order', async () => {
    const { root, press } = await render({ checklist: BASELINE_CHECKLIST });
    for (const [index, task] of BASELINE_CHECKLIST.tasks.entries()) {
      const picture = root.findByType(BaselinePicture);
      expect(picture.props.task.id).toBe(task.id);
      const image = picture.findByType(Image);
      const { width, height, left, top } = StyleSheet.flatten(image.props.style);
      expect(Math.round(Math.abs(left) / (width / 5))).toBe(index % 5);
      expect(Math.round(Math.abs(top) / (height / 2))).toBe(Math.floor(index / 5));
      await press('skip');
    }
  });

  test('a failed final save keeps the current picture and lets the parent retry', async () => {
    const onComplete = jest.fn();
    const { press, texts } = await render({ onComplete });
    await press('said');
    AsyncStorage.setItem.mockRejectedValueOnce(new Error('storage'));
    await press('said');
    expect(texts()).toContain('ball');
    expect(texts().join(' ')).toContain('could not be saved');
    expect(onComplete).not.toHaveBeenCalled();
    await press('said');
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect((await loadLastCompleted('kid')).responses).toHaveLength(2);
  });

  test('a second response while saving cannot overwrite the first answer', async () => {
    const { root } = await render();
    const said = root.findByProps({ testID: 'said' }).props.onPress;
    const skip = root.findByProps({ testID: 'skip' }).props.onPress;
    await ReactTestRenderer.act(async () => { await Promise.all([said(), skip()]); });
    expect((await loadInProgress('kid')).responses).toEqual([{ taskId: 'apple', result: 'said', attempts: 1 }]);
  });

  test('completion shows the saved score and word details immediately and on reopening', async () => {
    const first = await render();
    await first.press('said');
    await first.press('skip');
    expect(first.texts()).toEqual(expect.arrayContaining(['Baseline results', '100%', '1 of 1 pictures named',
      'Skipped', 'apple', 'ball', 'Skipped pictures are left out of the score.']));
    expect(first.root.findAllByProps({ testID: 'start-baseline' })).toHaveLength(0);
    const again = await render();
    expect(again.texts()).toContain('100%');
    expect(again.root.findAllByProps({ testID: 'baseline-change' })).toHaveLength(0);
  });

  test('shows previous results after 30 days, starts on request, then compares completed attempts', async () => {
    const first = await render();
    await first.press('said');
    for (let i = 0; i < 3; i++) await first.press('try-again');
    const day = 86400000;
    const early = await render({ now: () => NOW + 30 * day - 1 });
    expect(early.root.findAllByProps({ testID: 'start-baseline' })).toHaveLength(0);
    const second = await render({ now: () => NOW + 30 * day });
    expect(second.texts()).toContain('50%');
    await second.press('start-baseline');
    await second.press('said');
    await second.press('save-later');
    const resumed = await render({ now: () => NOW + 31 * day });
    expect(resumed.texts()).toContain('Resume screening');
    await resumed.press('start-baseline');
    expect(resumed.texts()).toContain('Task 2 of 2');
    await resumed.press('said');
    expect(resumed.texts()).toEqual(expect.arrayContaining(['100%', '50%', '50 percentage points higher']));
    expect(await loadCompletedHistory('kid')).toHaveLength(2);
    const urdu = await render({ language: 'ur', now: () => NOW + 32 * day }, 'ur');
    expect(urdu.texts()).toEqual(expect.arrayContaining(['ابتدائی جائزے کے نتائج', '50 فیصدی پوائنٹ اضافہ', 'سیب']));
  });

  test('an entirely skipped screening does not look like a score of zero', async () => {
    const { texts, press } = await render();
    await press('skip');
    await press('skip');
    expect(texts()).toContain('No score');
    expect(texts()).not.toContain('0%');
  });

  test('blocks a new check within 30 days of the last one (BR-6)', async () => {
    await saveBaseline({ childId: 'kid', status: 'complete', completedAt: new Date(NOW - 5 * 86400000).toISOString() });
    const { texts, root } = await render();
    expect(texts().some((t) => t.startsWith('A baseline check was completed recently.'))).toBe(true);
    expect(root.findAllByProps({ testID: 'said' })).toHaveLength(0);
  });
});
