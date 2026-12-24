import React from 'react';
import { AppState, BackHandler, Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';
import { api } from '../src/api/client';
import * as sessionStore from '../src/modules/m03_games/sessionStore';
import { createAccountPinStore } from '../src/modules/m01_onboarding/pinStore';

const act = ReactTestRenderer.act;
const tileLabel = (root, id) =>
  root.findAll((n) => n.props.testID === id && n.props.accessibilityLabel)[0].props.accessibilityLabel;

describe('AppNavigator integration flow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  test('a pending parent PIN retries while active even without a child profile', async () => {
    const guardian = { id: 'parent-1', email: 'parent@example.com', language: 'en', hasPin: false };
    const state = { '@silent_screen/auth_session': JSON.stringify({ token: 'test', guardian }) };
    const priorState = AppState.currentState;
    const storageMethods = ['getItem', 'setItem', 'removeItem'].map((k) => [k, AsyncStorage[k].getMockImplementation()]);
    AsyncStorage.getItem.mockImplementation(async (k) => state[k] ?? null);
    AsyncStorage.setItem.mockImplementation(async (k, v) => { state[k] = v; });
    AsyncStorage.removeItem.mockImplementation(async (k) => { delete state[k]; });
    const store = createAccountPinStore({ guardianId: guardian.id, saveRemotePin: jest.fn().mockRejectedValue(new Error('Network Error')) });
    const get = jest.spyOn(api, 'get').mockImplementation(async (url) => ({ data: url === '/auth/me' ? { guardian } : [] }));
    const put = jest.spyOn(api, 'put')
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValue({ data: { guardian: { ...guardian, hasPin: true, pinVersion: 'new' } } });
    let tree;
    try {
      AppState.currentState = 'active';
      await store.savePin('2468');
      await act(async () => { tree = ReactTestRenderer.create(<App />); });
      expect(put).toHaveBeenCalledTimes(1);
      await act(async () => { jest.advanceTimersByTime(30000); });
      expect(put).toHaveBeenCalledTimes(2);
      expect(put).toHaveBeenCalledWith('/auth/pin/sync', expect.objectContaining({ guardianId: guardian.id }));
      expect(JSON.parse(state['@silent_screen/parent_pin/parent-1']).pending).toBe(false);
      expect(JSON.parse(state['@silent_screen/auth_session']).guardian.hasPin).toBe(true);
      await act(async () => { jest.advanceTimersByTime(30000); });
      expect(put).toHaveBeenCalledTimes(2);
    } finally {
      await act(async () => tree?.unmount());
      AppState.currentState = priorState;
      for (const [key, impl] of storageMethods) AsyncStorage[key].mockImplementation(impl);
      get.mockRestore();
      put.mockRestore();
    }
  });

  test('renders LoginScreen when unauthenticated and navigates to Home -> ChildHome -> SoundImitation with BackHandler locked', async () => {
    jest.spyOn(api, 'post').mockResolvedValue({
      data: { token: 'jwt-1', guardian: { id: 'g-1', name: 'Awais', email: 'a@b.com', language: 'en' } },
    });
    jest.spyOn(api, 'get').mockResolvedValue({
      data: [{ _id: 'c-1', id: 'c-1', name: 'Ali', age: 5, language: 'en' }],
    });

    const addBackSpy = jest.spyOn(BackHandler, 'addEventListener');

    let tree;
    await act(async () => {
      tree = ReactTestRenderer.create(<App />);
    });

    const root = tree.root;
    expect(root.findByProps({ testID: 'auth-email' })).toBeTruthy();

    await act(async () => {
      root.findByProps({ testID: 'auth-email' }).props.onChangeText('a@b.com');
      root.findByProps({ testID: 'auth-password' }).props.onChangeText('Password123!');
    });

    await act(async () => {
      await root.findByProps({ testID: 'auth-submit' }).props.onPress();
    });

    expect(root.findByProps({ testID: 'child-mode' })).toBeTruthy();
    expect(root.findByProps({ testID: 'parent-portal' })).toBeTruthy();

    await act(async () => {
      root.findByProps({ testID: 'child-mode' }).props.onPress();
    });

    expect(root.findByProps({ testID: 'game-object_naming' })).toBeTruthy();
    const soundTile = root.findByProps({ testID: 'game-sound_imitation' });
    expect(tileLabel(root, 'game-sound_imitation')).toBe('Copy the sound, Level 1');
    expect(soundTile.findByProps({ testID: 'level-1' }).findAllByType(Text).map((n) => n.props.children)).toEqual([1]);
    expect(soundTile.findByProps({ testID: 'level-2' }).findAllByType(Text).map((n) => n.props.children)).toEqual([2, '\u{1F512}']);
    expect(addBackSpy).toHaveBeenCalledWith('hardwareBackPress', expect.any(Function));
    const backCb = addBackSpy.mock.calls[addBackSpy.mock.calls.length - 1][1];
    expect(backCb()).toBe(true);

    await act(async () => {
      root.findByProps({ testID: 'game-sound_imitation' }).props.onPress();
    });
    expect(root.findByProps({ testID: 'listening' })).toBeTruthy();

    await act(async () => {
      tree.unmount();
    });
  });

  test('passes promoted level and unlocked badges to ChildHomeScreen and game screen after passing rounds', async () => {
    AsyncStorage.getItem.mockImplementation(async (key) => {
      if (key === '@silent_screen/auth_session') {
        return JSON.stringify({
          token: 'jwt-1',
          guardian: { id: 'g-1', name: 'Awais', email: 'a@b.com', language: 'en' },
        });
      }
      if (key === '@silent_screen/auth_profiles') {
        return JSON.stringify([{ _id: 'c-1', id: 'c-1', name: 'Ali', age: 5, language: 'en' }]);
      }
      return null;
    });
    jest.spyOn(api, 'get').mockResolvedValue({
      data: [{ _id: 'c-1', id: 'c-1', name: 'Ali', age: 5, language: 'en' }],
    });
    jest.spyOn(sessionStore, 'getSessions').mockResolvedValue([1, 2, 3].map((i) => ({
      clientId: `s-${i}`,
      childId: 'c-1',
      activity: 'sound_imitation',
      level: 1,
      practiced: 3,
      correct: 3,
      partial: false,
    })));

    let tree;
    await act(async () => {
      tree = ReactTestRenderer.create(<App />);
    });

    await act(async () => {
      tree.root.findByProps({ testID: 'child-mode' }).props.onPress();
    });

    const soundTile = tree.root.findByProps({ testID: 'game-sound_imitation' });
    expect(tileLabel(tree.root, 'game-sound_imitation')).toBe('Copy the sound, Level 2');
    expect(soundTile.findByProps({ testID: 'level-1' }).findAllByType(Text).map((n) => n.props.children)).toEqual([1]);
    expect(soundTile.findByProps({ testID: 'level-2' }).findAllByType(Text).map((n) => n.props.children)).toEqual([2]);
    expect(soundTile.findByProps({ testID: 'level-3' }).findAllByType(Text).map((n) => n.props.children)).toEqual([3, '\u{1F512}']);

    await act(async () => {
      tree.unmount();
    });
    AsyncStorage.getItem.mockResolvedValue(null);
  });
});
