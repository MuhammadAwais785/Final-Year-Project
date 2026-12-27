import React from 'react';
import { BackHandler, Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';
import { api } from '../src/api/client';
import * as sessionStore from '../src/modules/m03_games/sessionStore';
import { hasMicrophonePermission, requestMicrophone } from '../src/utils/permissions';
import { loadConsent } from '../src/modules/m01_onboarding/consentStore';
import PrimaryButton from '../src/components/PrimaryButton';

jest.mock('../src/utils/permissions', () => ({
  hasMicrophonePermission: jest.fn(async () => true),
  requestMicrophone: jest.fn(async () => 'granted'),
}));

const consentFor = (childId) => JSON.stringify({
  childId, version: 1, updatedAt: '2026-01-01T00:00:00.000Z',
  audioLocalAllowed: true, cameraAllowed: false, derivedSyncAllowed: false,
});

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

  test('restoring a previous offline setup never uploads it or opens the portal offline', async () => {
    const guardian = { id: 'parent-1', email: 'parent@example.com', language: 'en', hasPin: false };
    const state = {
      '@silent_screen/auth_session': JSON.stringify({ token: 'test', guardian }),
      '@silent_screen/parent_pin/parent-1': JSON.stringify({ pending: true, hash: 'old', salt: 'old' }),
    };
    const storageMethods = ['getItem', 'setItem', 'removeItem'].map((k) => [k, AsyncStorage[k].getMockImplementation()]);
    AsyncStorage.getItem.mockImplementation(async (k) => state[k] ?? null);
    AsyncStorage.setItem.mockImplementation(async (k, v) => { state[k] = v; });
    AsyncStorage.removeItem.mockImplementation(async (k) => { delete state[k]; });
    const get = jest.spyOn(api, 'get').mockRejectedValue(new Error('Network Error'));
    const put = jest.spyOn(api, 'put').mockRejectedValue(new Error('Unexpected request'));
    let tree;
    try {
      await act(async () => { tree = ReactTestRenderer.create(<App />); });
      expect(state['@silent_screen/parent_pin/parent-1']).toBeUndefined();
      await act(async () => { tree.root.findByProps({ testID: 'parent-portal' }).props.onPress(); });
      expect(tree.root.findAllByProps({ testID: 'pin-key-1' })).toHaveLength(0);
      expect(tree.root.findByProps({ testID: 'pin-setup-retry' })).toBeTruthy();
      get.mockResolvedValue({ data: { guardian } });
      await act(async () => { tree.root.findByProps({ testID: 'pin-setup-retry' }).props.onPress(); });
      expect(tree.root.findByProps({ testID: 'pin-key-1' })).toBeTruthy();
      await act(async () => { jest.advanceTimersByTime(60000); });
      expect(put).not.toHaveBeenCalled();

      put.mockResolvedValue({ data: { guardian: { ...guardian, hasPin: true, pinVersion: 'v1' } } });
      for (const digit of '12341234') {
        await act(async () => { tree.root.findByProps({ testID: `pin-key-${digit}` }).props.onPress(); });
      }
      expect(tree.root.findAllByType(Text).some((item) => item.props.children === 'Saving your PIN…')).toBe(true);
      await act(async () => { jest.advanceTimersByTime(1); });
      expect(put).toHaveBeenCalledWith('/auth/pin', { pin: '1234' });
      expect(tree.root.findByProps({ testID: 'parent-pin-success' })).toBeTruthy();
      await act(async () => { jest.advanceTimersByTime(6000); });
      expect(tree.root.findAllByProps({ testID: 'parent-pin-success' })).toHaveLength(0);
    } finally {
      await act(async () => tree?.unmount());
      for (const [key, impl] of storageMethods) AsyncStorage[key].mockImplementation(impl);
      get.mockRestore();
      put.mockRestore();
    }
  });

  test('a sibling cannot reuse consent and only a PIN-confirmed save opens games for the selected child', async () => {
    const guardian = { id: 'g1', hasPin: true, pinVersion: 'v1', language: 'en' };
    const profiles = [
      { _id: 'c1', name: 'Ali', age: 6, language: 'en' },
      { _id: 'c2', name: 'Hamza', age: 5, language: 'ur' },
    ];
    const state = {
      '@silent_screen/auth_session': JSON.stringify({ token: 'test', guardian }),
      '@silent_screen/auth_profiles': JSON.stringify(profiles),
      '@silent_screen/consent/c1': consentFor('c1'),
    };
    const previous = ['getItem', 'setItem', 'removeItem'].map((k) => [k, AsyncStorage[k].getMockImplementation()]);
    AsyncStorage.getItem.mockImplementation(async (k) => state[k] ?? null);
    AsyncStorage.setItem.mockImplementation(async (k, value) => { state[k] = value; });
    AsyncStorage.removeItem.mockImplementation(async (k) => { delete state[k]; });
    const get = jest.spyOn(api, 'get').mockRejectedValue(new Error('Network Error'));
    const post = jest.spyOn(api, 'post').mockImplementation(async (path) => {
      if (path === '/auth/pin/verify') return { data: { valid: true, pinVersion: 'v1' } };
      throw new Error('Network Error');
    });
    let tree;
    const press = async (testID) => act(async () => { tree.root.findByProps({ testID }).props.onPress(); });
    const pin = async () => {
      for (const digit of '1234') await press(`pin-key-${digit}`);
      await act(async () => { jest.advanceTimersByTime(1); });
    };
    try {
      await act(async () => { tree = ReactTestRenderer.create(<App />); });
      await press('child-mode');
      await press('pick-c2');
      expect(tree.root.findAllByProps({ testID: 'game-blow_balloon' })).toHaveLength(0);
      expect(tree.root.findAllByProps({ testID: 'game-sound_imitation' })).toHaveLength(0);
      expect(tree.root.findAllByType(Text).some((n) => n.props.children === 'والدین سے مدد لیں')).toBe(true);
      expect(hasMicrophonePermission).not.toHaveBeenCalled();
      expect(requestMicrophone).not.toHaveBeenCalled();
      await press('child-permission-portal');
      await pin();
      await press('nav-consent');
      expect(tree.root.findByProps({ testID: 'consent-child' }).props.children).toBe('Hamza');
      await act(async () => { tree.root.findByType(PrimaryButton).props.onPress(); });
      expect(requestMicrophone).not.toHaveBeenCalled();
      post.mockRejectedValue(new Error('Network Error'));
      await pin();
      expect(requestMicrophone).toHaveBeenCalledTimes(1);
      expect(tree.root.findByProps({ testID: 'consent-success' })).toBeTruthy();
      expect((await loadConsent('c2')).audioLocalAllowed).toBe(true);
      expect(state['@silent_screen/consent/c1']).toBe(consentFor('c1'));
    } finally {
      await act(async () => tree?.unmount());
      for (const [key, impl] of previous) AsyncStorage[key].mockImplementation(impl);
      get.mockRestore();
      post.mockRestore();
    }
  });

  test('skips the introduction, signs in and navigates to Home -> ChildHome -> SoundImitation with BackHandler locked', async () => {
    AsyncStorage.getItem.mockImplementation(async (key) => key === '@silent_screen/consent/c-1' ? consentFor('c-1') : null);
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
    expect(root.findAllByProps({ testID: 'auth-email' })).toHaveLength(0);
    await act(async () => { root.findByProps({ testID: 'welcome-skip' }).props.onPress(); });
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
    expect(soundTile.findByProps({ testID: 'level-2' }).findAllByType(Text).map((n) => n.props.children)).toEqual([2]);
    expect(soundTile.findByProps({ testID: 'level-2' }).findByProps({ name: 'lock' })).toBeTruthy();
    expect(addBackSpy).toHaveBeenCalledWith('hardwareBackPress', expect.any(Function));
    const backCb = addBackSpy.mock.calls[addBackSpy.mock.calls.length - 1][1];
    expect(backCb()).toBe(true);

    await act(async () => {
      root.findByProps({ testID: 'game-sound_imitation' }).props.onPress();
    });
    expect(root.findAllByProps({ testID: 'listening' })).toHaveLength(0);
    await act(async () => {
      root.findByProps({ testID: 'sound-speech' }).props.onPress();
    });
    expect(root.findByProps({ testID: 'listening' })).toBeTruthy();

    await act(async () => {
      tree.unmount();
    });
  });

  test('passes promoted level and unlocked badges to ChildHomeScreen and game screen after passing rounds', async () => {
    AsyncStorage.getItem.mockImplementation(async (key) => {
      if (key === '@silent_screen/consent/c-1') return consentFor('c-1');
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
    jest.spyOn(sessionStore, 'getPracticeHistory').mockResolvedValue({ attempts: [], sessions: [1, 2, 3].map((i) => ({
      clientId: `s-${i}`,
      childId: 'c-1',
      activity: 'sound_imitation',
      level: 1,
      practiced: 3,
      correct: 3,
      partial: false,
    })) });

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
    expect(soundTile.findByProps({ testID: 'level-3' }).findAllByType(Text).map((n) => n.props.children)).toEqual([3]);
    expect(soundTile.findByProps({ testID: 'level-3' }).findByProps({ name: 'lock' })).toBeTruthy();

    await act(async () => {
      tree.unmount();
    });
    AsyncStorage.getItem.mockResolvedValue(null);
  });
});
