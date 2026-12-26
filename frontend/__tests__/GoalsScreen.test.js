import React, { useEffect } from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { ChildProfileProvider, useChildProfile } from '../test-utils/childProfile';
import GoalsScreen from '../src/modules/m01_onboarding/GoalsScreen';
import { getGoals, saveGoals } from '../src/modules/m01_onboarding/goalsStore';
import { saveBaseline } from '../src/modules/m01_onboarding/baselineStore';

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

function SetChild() {
  const { setChild } = useChildProfile();
  useEffect(() => setChild({ _id: 'kid', name: 'Ali', age: 5, language: 'en' }), [setChild]);
  return null;
}

let tree;
async function render(props = {}) {
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<ChildProfileProvider><SetChild /><GoalsScreen {...props} /></ChildProfileProvider>);
  });
  const root = tree.root;
  const find = (testID) => root.findAllByProps({ testID }).filter((n) => typeof n.type === 'string' || n.props.onPress || n.props.onChangeText)[0];
  const press = (testID) => ReactTestRenderer.act(async () => root.findByProps({ testID }).props.onPress());
  const texts = () => root.findAllByType(Text).map((t) => [].concat(t.props.children).flat().join(''));
  const count = () => root.findAll((n) => typeof n.props.testID === 'string' && /^goal-\d+$/.test(n.props.testID) && typeof n.type === 'string').length;
  return { root, find, press, texts, count };
}

const baseline = { baselineId: 'b', childId: 'kid', status: 'complete', completedAt: '2026-11-01T00:00:00Z',
  responses: ['apple', 'ball', 'cat'].map((taskId) => ({ taskId, result: 'inconclusive', attempts: 3 })) };

beforeEach(async () => { await AsyncStorage.clear(); jest.clearAllMocks(); });
afterEach(async () => { if (tree) await ReactTestRenderer.act(async () => tree.unmount()); tree = null; });

describe('GoalsScreen (FR-3, BR-7)', () => {
  test('prefills from the baseline suggestions', async () => {
    await saveBaseline(baseline);
    const s = await render();
    expect(s.count()).toBe(3);
    expect(s.find('target-2').props.value).toBe('2');
    expect(s.find('skill-naming_objects').props.accessibilityState.checked).toBe(true);
    expect(s.texts()).toContain('Named 0 of 1 in screening');
    expect(s.texts()).toContain('Weekly word target');
    expect(s.find('target-0').props.value).toBe('5');
  });

  test('saves a custom skill schedule, then closes and renews it from the editor', async () => {
    const reopen = async () => {
      if (tree) await ReactTestRenderer.act(async () => tree.unmount());
      return render();
    };
    const skill = () => tree.root.findByProps({ testID: 'goal-2' });
    const pressSkill = (accessibilityLabel) => ReactTestRenderer.act(async () =>
      skill().findByProps({ accessibilityLabel }).props.onPress());
    const editor = await reopen();
    await ReactTestRenderer.act(async () =>
      skill().findByProps({ label: 'Custom goal name (optional)' }).props.onChangeText('  Everyday items  '));
    await pressSkill('Edit schedule');
    await pressSkill('Increase Sessions per week');
    await pressSkill('Decrease Duration in weeks');
    await editor.press('save-goals');
    const saved = (await getGoals('kid'))[2];
    expect(saved.plan).toMatchObject({ title: 'Everyday items', frequency: 4, weeks: 3 });
    const closing = await reopen();
    await pressSkill('Close goal');
    await closing.press('save-goals');
    expect((await getGoals('kid'))[2].plan.closedAt).toBeGreaterThanOrEqual(saved.plan.start);
    const renewing = await reopen();
    await pressSkill('Renew goal');
    await renewing.press('save-goals');
    const renewed = (await getGoals('kid'))[2];
    expect(renewed.plan.closedAt).toBeUndefined();
    expect(renewed.plan.start).toBeGreaterThan(saved.plan.start);
    expect(renewed.plan).toMatchObject({ title: 'Everyday items', frequency: 4, weeks: 3 });
  });

  test('keeps a saved target and offers missing goals without writing them automatically', async () => {
    await saveGoals('kid', [{ id: 'g', type: 'daily_minutes', target: 20 }]);
    const s = await render();
    expect(s.count()).toBe(3);
    expect(s.find('target-0').props.value).toBe('20');
    expect(await getGoals('kid')).toEqual([{ id: 'g', type: 'daily_minutes', target: 20 }]);
  });

  test('adds and removes goals, respecting the maximum', async () => {
    const s = await render();
    await s.press('skill-naming_animals');
    await s.press('skill-naming_food');
    expect(s.find('skill-colours').props.disabled).toBe(true);
    expect(s.texts().join(' ')).toContain('uncheck one first');
    await s.press('skill-naming_objects');
    expect(s.find('skill-colours').props.disabled).toBe(false);
    await s.press('skill-colours');
    await s.press('save-goals');
    expect((await getGoals('kid')).map((g) => g.skill).filter(Boolean)).toEqual(['naming_animals', 'naming_food', 'colours']);
  });

  test('explains the selected time and games and requires a skill in the portal too', async () => {
    const s = await render();
    expect(s.texts()).toContain('Try 5 minutes in the morning and 5 in the evening.');
    await s.press('increase-1');
    expect(s.texts()).toContain('Try 5 minutes in the morning and 6 in the evening.');
    await s.press('skill-naming_objects');
    expect(s.find('save-goals').props.disabled).toBe(true);
    await s.press('skill-colours');
    expect(s.texts().join(' ')).toContain('name of the colour');
    expect(s.texts().join(' ')).not.toContain('What is this?');
    expect(s.find('save-goals').props.disabled).toBe(false);
  });

  test('target controls support direct input and stop at the allowed limits', async () => {
    await saveGoals('kid', [
      { id: 'words', type: 'weekly_words', target: 1 },
      { id: 'time', type: 'daily_minutes', target: 30 },
    ]);
    const s = await render();
    expect(s.find('decrease-0').props.disabled).toBe(true);
    expect(s.find('increase-1').props.disabled).toBe(true);
    await s.press('increase-0');
    await s.press('decrease-1');
    expect(s.find('target-0').props.value).toBe('2');
    expect(s.find('target-1').props.value).toBe('29');
    await ReactTestRenderer.act(async () => s.find('target-1').props.onChangeText(''));
    await s.press('increase-1');
    expect(s.find('target-1').props.value).toBe('5');
  });

  test('a read failure offers retry without replacing saved goals with defaults', async () => {
    await saveGoals('kid', [{ id: 'words', type: 'weekly_words', target: 18 }]);
    AsyncStorage.getItem.mockRejectedValueOnce(new Error('read failed'));
    const s = await render();
    expect(s.count()).toBe(0);
    expect(s.find('save-goals')).toBeUndefined();
    await ReactTestRenderer.act(async () => s.root.findByProps({ accessibilityLabel: 'Try again' }).props.onPress());
    expect(s.find('target-0').props.value).toBe('18');
  });

  test('shows validation errors inline and does not save', async () => {
    const s = await render();
    await ReactTestRenderer.act(async () => s.find('target-0').props.onChangeText('999'));
    await s.press('save-goals');
    expect(s.texts().join(' ')).toContain('Enter 1 to 26 words.');
    expect(await getGoals('kid')).toBeNull();
  });

  test('saves valid edits and calls onSaved once on a double tap', async () => {
    const onSaved = jest.fn();
    const s = await render({ onSaved });
    await ReactTestRenderer.act(async () => s.find('target-0').props.onChangeText('12'));
    const button = s.root.findByProps({ testID: 'save-goals' });
    await ReactTestRenderer.act(async () => { button.props.onPress(); button.props.onPress(); });
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(AsyncStorage.setItem).toHaveBeenCalledTimes(1);
    expect((await getGoals('kid'))[0].target).toBe(12);
  });

  test('does not update state after unmount', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    const s = await render();
    let pending;
    await ReactTestRenderer.act(async () => {
      pending = s.root.findByProps({ testID: 'save-goals' }).props.onPress();
      tree.unmount();
    });
    await ReactTestRenderer.act(async () => { await pending; });
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
    tree = null;
  });

  test('renders Urdu text in its own right-to-left Text', async () => {
    const s = await render({ language: 'ur' });
    expect(s.texts()).toContain('اہداف');
    await ReactTestRenderer.act(async () => s.find('target-0').props.onChangeText('۱۲'));
    expect(s.find('target-0').props.value).toBe('12');
    const title = s.root.findAllByType(Text).find((t) => t.props.children === 'ہفتہ وار الفاظ کا ہدف');
    expect(title.props.style.flat ? title.props.style.flat() : title.props.style).toEqual(expect.arrayContaining([expect.objectContaining({ writingDirection: 'rtl' })]));
    expect(s.texts().some((x) => /[a-z]/i.test(x) && /[؀-ۿ]/.test(x))).toBe(false);
  });

  test('text field input: letters and empty become an error, minus signs are dropped', async () => {
    const s = await render();
    await ReactTestRenderer.act(async () => s.find('target-0').props.onChangeText('abc'));
    expect(s.find('target-0').props.value).toBe('');
    await s.press('save-goals');
    expect(s.texts().join(' ')).toContain('Enter 1 to 26 words.');
    await ReactTestRenderer.act(async () => s.find('target-0').props.onChangeText('-7'));
    expect(s.find('target-0').props.value).toBe('7');
    await ReactTestRenderer.act(async () => s.find('target-1').props.onChangeText('0'));
    await s.press('save-goals');
    expect(s.texts().join(' ')).toContain('Enter 5 to 30 minutes.');
    expect(await getGoals('kid')).toBeNull();
  });

  test('a failed save shows a message and lets the parent try again', async () => {
    const onSaved = jest.fn();
    const s = await render({ onSaved });
    AsyncStorage.setItem.mockImplementationOnce(async () => { throw new Error('disk full'); });
    await s.press('save-goals');
    expect(onSaved).not.toHaveBeenCalled();
    expect(s.texts()).toContain('Could not save. Please try again.');
    expect(s.root.findByProps({ testID: 'save-goals' }).props.disabled).toBe(false);
    await s.press('save-goals');
    expect(onSaved).toHaveBeenCalledTimes(1);
  });
});
