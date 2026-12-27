import React, { useEffect } from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { ChildProfileProvider, useChildProfile } from '../test-utils/childProfile';
import { LanguageProvider } from '../src/context/LanguageContext';
import AvatarSettingsScreen from '../src/modules/m02_avatar/AvatarSettingsScreen';
import { AVATAR_TEXT } from '../src/modules/m02_avatar/avatarText';
import doctorVoice from '../src/modules/m02_avatar/doctorVoice';
import { clearAvatarCache, getAvatar, saveAvatar } from '../src/modules/m02_avatar/avatarStore';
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
function SetChild() {
  const { setChild } = useChildProfile();
  useEffect(() => setChild({ _id: 'kid', name: 'Ali', age: 5, language: 'en' }), [setChild]);
  return null;
}

let tree;
async function render(props = {}) {
  await act(async () => {
    tree = ReactTestRenderer.create(<LanguageProvider><ChildProfileProvider><SetChild /><AvatarSettingsScreen {...props} /></ChildProfileProvider></LanguageProvider>);
  });
  const root = tree.root;
  return {
    root,
    input: () => root.findByType(TextInput),
    type: (v) => act(async () => root.findByType(TextInput).props.onChangeText(v)),
    pick: (b) => act(async () => root.findByProps({ testID: `option-${b}` }).props.onPress()),
    choose: (id) => act(async () => root.findByProps({ testID: 'wardrobe-' + id }).props.onPress()),
    save: () => act(async () => root.findByProps({ testID: 'save-avatar' }).props.onPress()),
    texts: () => root.findAllByType(Text).map((t) => [].concat(t.props.children).flat().join('')),
    backdrop: () => StyleSheet.flatten(root.findByProps({ testID: 'avatar-backdrop' }).props.style).backgroundColor,
    hasBackdrop: () => root.findAllByProps({ testID: 'avatar-backdrop' }).length > 0,
  };
}

beforeEach(async () => { await AsyncStorage.clear(); jest.clearAllMocks(); });
afterEach(async () => {
  clearAvatarCache();
  if (tree) await act(async () => tree.unmount());
  tree = null;
  jest.restoreAllMocks();
});

describe('AvatarSettingsScreen (UC-6, BR-9)', () => {
  test('shows a cap conflict, keeps the draft local and applies reset only on Save', async () => {
    const s = await render();
    await s.choose('cap');
    expect(s.texts()).toContain(AVATAR_TEXT.en.errors.capNeedsScrubs);
    expect(s.root.findByProps({ testID: 'save-avatar' }).props.disabled).toBe(true);
    await s.choose('blue');
    await s.choose('glasses');
    await s.choose('stethoscope');
    expect(s.texts()).not.toContain(AVATAR_TEXT.en.errors.capNeedsScrubs);
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    await s.save();
    const look = { outfit: 'blue', cap: true, glasses: true, stethoscope: false };
    expect((await getAvatar('kid')).appearance).toEqual(look);
    await act(async () => s.root.findByProps({ testID: 'reset-avatar' }).props.onPress());
    expect((await getAvatar('kid')).appearance).toEqual(look);
    await s.save();
    expect((await getAvatar('kid')).appearance).toEqual({
      outfit: 'coat', cap: false, glasses: false, stethoscope: true,
    });
  });

  test('preview speaks only on request, in the child language, and preserves the text on failure', async () => {
    const speak = jest.spyOn(doctorVoice, 'speakPrompt').mockResolvedValue(false);
    const s = await render({ language: 'ur' });
    await s.type('Sunny');
    const press = (id) => act(async () => s.root.findByProps({ testID: id }).props.onPress());
    await press('preview-gesture');
    const greeting = s.texts().find((line) => line.startsWith('Good '));
    expect(greeting).toContain(", Ali! Let's play!");
    expect(speak).not.toHaveBeenCalled();
    await press('preview-greeting');
    expect(speak).toHaveBeenCalledWith(greeting, 'en', expect.objectContaining({ personalized: true }));
    expect(s.texts()).toEqual(expect.arrayContaining([greeting, AVATAR_TEXT.ur.noVoice]));
    for (let step = 0; step < 5; step++) await press('preview-gesture');
    expect(s.texts()).toContain("Ali, let's try again!");
    expect(speak).toHaveBeenCalledTimes(1);
    await press('preview-feedback');
    expect(speak).toHaveBeenLastCalledWith("Ali, let's try again!", 'en', expect.objectContaining({ personalized: true }));
    await press('preview-gesture');
    await press('preview-gesture');
    expect(s.texts()).toContain('Great job, Ali!');
    expect(speak).toHaveBeenCalledTimes(2);
  });

  test('starts with the default Doctor and no backdrop', async () => {
    const s = await render();
    expect(s.input().props.value).toBe('');
    expect(s.hasBackdrop()).toBe(false);
    expect(s.texts()).toContain('Doctor');
  });

  test('loads the saved look for the child', async () => {
    await saveAvatar('kid', { name: 'Sunny', background: 'sky' });
    const s = await render();
    expect(s.input().props.value).toBe('Sunny');
    expect(s.backdrop()).toBe(colors.sky);
  });

  test('the preview updates as you type and pick', async () => {
    const s = await render();
    await s.type('Sunny');
    expect(s.texts()).toContain('Sunny');
    await s.pick('peach');
    expect(s.backdrop()).toBe(colors.peach);
    await s.type('');
    expect(s.texts()).toContain('Doctor');
  });

  test('saves per child, trimmed, and calls onSaved', async () => {
    const onSaved = jest.fn();
    const s = await render({ onSaved });
    await s.type('  Sunny ');
    await s.pick('mint');
    await s.save();
    expect(await getAvatar('kid')).toEqual({ name: 'Sunny', background: 'mint' });
    expect(onSaved).toHaveBeenCalledWith({ name: 'Sunny', background: 'mint' });
  });

  test('shows a kind error under the name and does not save', async () => {
    const onSaved = jest.fn();
    const s = await render({ onSaved });
    await s.type('a');
    await s.save();
    expect(s.texts()).toContain(AVATAR_TEXT.en.errors.nameLength);
    await s.type('Stupid');
    await s.save();
    expect(s.texts()).toContain(AVATAR_TEXT.en.errors.nameBlocked);
    expect(onSaved).not.toHaveBeenCalled();
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    await s.type('Sunny'); // editing clears the error
    expect(s.texts()).not.toContain(AVATAR_TEXT.en.errors.nameBlocked);
  });

  test('a double tap saves once', async () => {
    let release;
    const store = { loadSavedAvatar: async () => null, saveAvatar: jest.fn(() => new Promise((r) => { release = r; })) };
    const s = await render({ store });
    await s.type('Sunny');
    const press = s.root.findByProps({ testID: 'save-avatar' }).props.onPress;
    await act(async () => { press(); press(); });
    await act(async () => release({ name: 'Sunny', background: 'sky' }));
    expect(store.saveAvatar).toHaveBeenCalledTimes(1);
  });

  test('a missing child shows a way back without reading or saving another profile', async () => {
    const store = { loadSavedAvatar: jest.fn() };
    await act(async () => {
      tree = ReactTestRenderer.create(<LanguageProvider><ChildProfileProvider>
        <AvatarSettingsScreen language="ur" store={store} />
      </ChildProfileProvider></LanguageProvider>);
    });
    expect(tree.root.findAllByType(Text).map((node) => node.props.children)).toContain(AVATAR_TEXT.ur.selectChild);
    expect(tree.root.findAllByProps({ testID: 'save-avatar' })).toHaveLength(0);
    expect(store.loadSavedAvatar).not.toHaveBeenCalled();
  });

  test('a failed load offers retry without exposing a blank draft for Save', async () => {
    const loadSavedAvatar = jest.fn().mockRejectedValueOnce(new Error('disk'))
      .mockResolvedValueOnce({ name: 'Sunny', background: 'mint' });
    const s = await render({ store: { loadSavedAvatar } });
    expect(s.texts()).toContain(AVATAR_TEXT.en.loadFailed);
    expect(s.root.findAllByProps({ testID: 'save-avatar' })).toHaveLength(0);
    await act(async () => s.root.findByProps({ accessibilityLabel: 'Try again' }).props.onPress());
    expect(s.input().props.value).toBe('Sunny');
    expect(loadSavedAvatar).toHaveBeenCalledTimes(2);
  });

  test('shows a message when saving fails and allows a retry', async () => {
    const store = { loadSavedAvatar: async () => null, saveAvatar: jest.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce({}) };
    const onSaved = jest.fn();
    const s = await render({ store, onSaved });
    await s.save();
    expect(s.texts()).toContain(AVATAR_TEXT.en.saveFailed);
    await s.save();
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  test('does not set state after unmount', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    let release;
    const onSaved = jest.fn();
    const store = { loadSavedAvatar: async () => null, saveAvatar: () => new Promise((r) => { release = r; }) };
    const s = await render({ store, onSaved });
    await act(async () => { s.root.findByProps({ testID: 'save-avatar' }).props.onPress(); });
    await act(async () => tree.unmount());
    tree = null;
    await act(async () => release({}));
    expect(onSaved).not.toHaveBeenCalled();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  test('back button calls onBack', async () => {
    const onBack = jest.fn();
    const s = await render({ onBack });
    act(() => s.root.findByProps({ accessibilityLabel: 'Back' }).props.onPress());
    expect(onBack).toHaveBeenCalled();
  });

  test('English shows one language only', async () => {
    const s = await render();
    s.texts().forEach((t) => expect(t).not.toMatch(/[؀-ۿ]/));
    expect(s.texts()).toEqual(expect.arrayContaining([AVATAR_TEXT.en.title, AVATAR_TEXT.en.name, AVATAR_TEXT.en.save, 'None', 'Sky', 'Mint']));
  });

  test('Urdu is one language, right to left, one script per Text', async () => {
    const s = await render({ language: 'ur' });
    s.texts().forEach((t) => expect(t).not.toMatch(/[A-Za-z]/));
    expect(s.texts()).toEqual(expect.arrayContaining([AVATAR_TEXT.ur.title, AVATAR_TEXT.ur.name, AVATAR_TEXT.ur.save, 'کوئی نہیں', 'آسمانی']));
    const rtl = s.root.findAllByType(Text).filter((t) => [].concat(t.props.style).flat().some((x) => x && x.writingDirection === 'rtl'));
    expect(rtl.length).toBeGreaterThan(5);
    expect(StyleSheet.flatten(s.input().props.style).writingDirection).toBe('rtl');
    await s.save();
    await s.type('x');
    await s.save();
    expect(s.texts()).toContain(AVATAR_TEXT.ur.errors.nameLength);
  });

  test('an Urdu name shows in the preview', async () => {
    const s = await render({ language: 'ur' });
    await s.type('ننھا');
    expect(s.texts()).toContain('ننھا');
    await s.save();
    expect((await getAvatar('kid')).name).toBe('ننھا');
  });
});
