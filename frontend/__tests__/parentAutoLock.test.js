import React from 'react';
import { AppState, DeviceEventEmitter, NativeModules, PermissionsAndroid, Platform, Share } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fs } from 'react-native-blob-util';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';
import { api } from '../src/api/client';
import PrimaryButton from '../src/components/PrimaryButton';
import { LANGUAGE_KEY } from '../src/context/LanguageContext';
import PinScreen from '../src/modules/m01_onboarding/PinScreen';
import { PIN_TEXT } from '../src/modules/m01_onboarding/pinText';
import { savePin } from '../src/modules/m01_onboarding/pinStore';

jest.mock('../src/modules/m08_sync/syncService', () => ({ syncWithRetry: jest.fn() }));
jest.mock('../src/utils/permissions', () => ({
  ...jest.requireActual('../src/utils/permissions'),
  hasMicrophonePermission: jest.fn(async () => true),
}));

const { act } = ReactTestRenderer;
const originalOS = Platform.OS;
const originalState = AppState.currentState;
const originalReports = NativeModules.ReportFiles;
const guardian = { id: 'g1', hasPin: true, pinVersion: 'v1', language: 'en' };
const listeners = new Set();
let tree;
let storage;

const find = (testID) => tree.root.findByProps({ testID });
const absent = (testID) => expect(tree.root.findAllByProps({ testID })).toHaveLength(0);
const press = async (testID) => act(async () => { find(testID).props.onPress(); });
const mount = async () => act(async () => { tree = ReactTestRenderer.create(<App />); });
const change = async (...states) => act(async () => {
  states.forEach((state) => [...listeners].forEach((onChange) => onChange(state)));
});
const enter = async (digits) => {
  for (const digit of digits) await press(`pin-key-${digit}`);
  await act(async () => { jest.advanceTimersByTime(1); });
};
const unlock = async () => {
  await mount();
  await press('parent-portal');
  await enter('1234');
  expect(find('nav-account')).toBeTruthy();
};

beforeEach(async () => {
  AppState.currentState = 'active';
  jest.useFakeTimers();
  jest.clearAllMocks();
  storage = {
    '@silent_screen/auth_session': JSON.stringify({ token: 'local-test', guardian }),
    '@silent_screen/auth_profiles': JSON.stringify([{ _id: 'c1', name: 'Ali', age: 5, language: 'en' }]),
    '@silent_screen/consent/c1': JSON.stringify({
      childId: 'c1', audioLocalAllowed: true, cameraAllowed: false, derivedSyncAllowed: false,
      version: 1, updatedAt: '2026-01-01T00:00:00.000Z',
    }),
  };
  AsyncStorage.getItem.mockImplementation(async (key) => storage[key] ?? null);
  AsyncStorage.setItem.mockImplementation(async (key, value) => { storage[key] = value; });
  AsyncStorage.removeItem.mockImplementation(async (key) => { delete storage[key]; });
  await savePin('1234', '@silent_screen/parent_pin/g1', { version: 'v1' });
  jest.spyOn(api, 'get').mockRejectedValue(new Error('Network Error'));
  jest.spyOn(api, 'post').mockRejectedValue(new Error('Network Error'));
  jest.spyOn(AppState, 'addEventListener').mockImplementation((type, callback) => {
    if (type === 'change') listeners.add(callback);
    return { remove: () => listeners.delete(callback) };
  });
});

afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = null;
  Platform.OS = originalOS;
  AppState.currentState = originalState;
  NativeModules.ReportFiles = originalReports;
  listeners.clear();
  jest.restoreAllMocks();
  jest.clearAllTimers();
  jest.useRealTimers();
});

test('five minutes without portal activity discard the stack and require a PIN', async () => {
  await unlock();
  await act(async () => { jest.advanceTimersByTime(4 * 60000); });
  await press('nav-account');
  await act(async () => { jest.advanceTimersByTime(60001); });
  absent('pin-instructions');
  await act(async () => { jest.advanceTimersByTime(4 * 60000); });
  absent('parent-privacy-cover');
  expect(find('pin-instructions').props.children).toBe(PIN_TEXT.en.autoLocked);
});

test('backgrounding a nested parent form discards the form, and Back from the lock returns home', async () => {
  await unlock();
  await press('nav-account');
  await act(async () => { find('account-current-password').props.onChangeText('unfinished'); });
  await change('inactive', 'active');
  expect(find('account-current-password').props.value).toBe('unfinished');
  await change('background');
  expect(find('parent-privacy-cover')).toBeTruthy();
  absent('account-current-password');
  absent('nav-account');
  await change('active');
  expect(find('pin-instructions').props.children).toBe(PIN_TEXT.en.autoLocked);
  expect(tree.root.findByType(PinScreen).props.verifyOnly).toBe(true);
  await act(async () => tree.root.findByType(PinScreen).props.onBack());
  expect(find('parent-portal')).toBeTruthy();
  absent('pin-key-1');
  absent('nav-account');
  absent('account-current-password');
});

test('quick switches lock the portal offline, retain failed attempts and let the confirmed PIN reopen it', async () => {
  storage[LANGUAGE_KEY] = 'ur';
  await unlock();
  await change('background', 'active');
  expect(find('pin-instructions').props.children).toBe(PIN_TEXT.ur.autoLocked);
  await enter('0000');
  expect(find('pin-message')).toBeTruthy();
  absent('nav-account');
  await enter('12');
  await change('background', 'active');
  expect(JSON.parse(storage['@silent_screen/pin_lock/g1']).failedAttempts).toBe(1);
  await enter('1234');
  expect(find('nav-account')).toBeTruthy();
  await change('background', 'active');
  expect(find('pin-instructions').props.children).toBe(PIN_TEXT.ur.autoLocked);
});

test('a PIN verification started before backgrounding cannot unlock after resume', async () => {
  let finish;
  api.post.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  await mount();
  await press('parent-portal');
  await enter('1234');
  await change('background', 'active');
  await act(async () => finish({ data: { valid: true, pinVersion: 'v1' } }));
  absent('nav-account');
  expect(find('pin-key-1')).toBeTruthy();
});

test('initial PIN setup loses its pending digits and requires a fresh online check', async () => {
  const firstLogin = { ...guardian, hasPin: false, pinVersion: null };
  storage['@silent_screen/auth_session'] = JSON.stringify({ token: 'local-test', guardian: firstLogin });
  delete storage['@silent_screen/parent_pin/g1'];
  await mount();
  api.get.mockResolvedValueOnce({ data: { guardian: firstLogin } });
  await press('parent-portal');
  await enter('1234');
  expect(find('pin-instructions').props.children).toBe(PIN_TEXT.en.confirmHint);
  await change('background', 'active');
  expect(find('pin-setup-retry')).toBeTruthy();
  absent('pin-key-1');
  api.get.mockResolvedValueOnce({ data: { guardian: firstLogin } });
  await press('pin-setup-retry');
  expect(find('pin-instructions').props.children).toBe(PIN_TEXT.en.createHint);
  expect(storage['@silent_screen/parent_pin/g1']).toBeUndefined();
});

test('switching apps does not remove an active wrong-PIN lockout', async () => {
  await unlock();
  await change('background', 'active');
  for (let n = 0; n < 5; n += 1) await enter('0000');
  expect(find('pin-key-1').props.disabled).toBe(true);
  await change('background', 'active');
  expect(find('pin-key-1').props.disabled).toBe(true);
  absent('nav-account');
});

test('a late successful reset does not open the portal or bring back the password form', async () => {
  let finish;
  jest.spyOn(api, 'put').mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  await mount();
  await press('parent-portal');
  await act(async () => tree.root.findByType(PinScreen).props.onForgotPin());
  await act(async () => {
    find('reset-password').props.onChangeText('account test password');
    find('reset-new-pin').props.onChangeText('6789');
    find('reset-confirm-pin').props.onChangeText('6789');
  });
  await press('reset-pin-submit');
  await change('background', 'active');
  await act(async () => finish({ data: { guardian: { ...guardian, pinVersion: 'v2' } } }));
  absent('nav-account');
  absent('reset-password');
  expect(find('pin-key-1')).toBeTruthy();
});

test('saving settings and pausing a screening return to the portal and lock with it', async () => {
  await unlock();
  for (const [route, action] of [['nav-goals', 'save-goals'], ['nav-avatar', 'save-avatar'], ['nav-baseline', 'save-later']]) {
    await press(route);
    await press(action);
    expect(find('parent-edit-success')).toBeTruthy();
    expect(find('nav-account')).toBeTruthy();
    await act(async () => { jest.advanceTimersByTime(6000); });
    absent('parent-edit-success');
  }
  await change('background', 'active');
  absent('nav-account');
  expect(find('pin-key-1')).toBeTruthy();
});

test('a completed baseline stays readable from the portal and dashboard, then locks in the background', async () => {
  await unlock();
  await press('nav-baseline');
  for (let i = 0; i < 20; i++) {
    if (i < 7) {
      await press('screening-start');
      await act(async () => { await jest.advanceTimersByTimeAsync(1600); });
    } else await press('skip');
  }
  expect(find('baseline-score').props.children).toBe('100%');
  await press('close-baseline-results');
  await press('save-goals');
  await press('nav-dashboard');
  await press('open-baseline-results');
  expect(find('baseline-score').props.children).toBe('100%');
  absent('start-baseline');
  await change('background', 'active');
  absent('baseline-score');
  expect(find('pin-key-1')).toBeTruthy();
});

test('a late native PDF is removed after PIN lock without displaying the report', async () => {
  let resolvePdf;
  storage['@silent_screen/sessions/c1'] = JSON.stringify({ sessions: [{
    childId: 'c1', clientId: 'a', startedAt: Date.now() - 60000, endedAt: Date.now(),
    stars: 1, practiced: 1, activity: 'object_naming',
  }] });
  const render = jest.fn(() => new Promise((resolve) => { resolvePdf = resolve; }));
  NativeModules.ReportFiles = { render, preview: jest.fn(), present: jest.fn() };
  const share = jest.spyOn(Share, 'share').mockResolvedValue({});
  await unlock();
  await press('nav-reports');
  await press('export-pdf');
  expect(render).toHaveBeenCalledTimes(1);
  await change('background', 'active');
  await act(async () => { resolvePdf(render.mock.calls[0][0]); });
  expect(share).not.toHaveBeenCalled();
  expect(fs.unlink).toHaveBeenCalledWith('/mock/cache/ss-reports/' + render.mock.calls[0][0]);
  expect(NativeModules.ReportFiles.preview).not.toHaveBeenCalled();
  expect(NativeModules.ReportFiles.present).not.toHaveBeenCalled();
  absent('share-report');
  expect(find('pin-key-1')).toBeTruthy();
});

test('the same home and game screens stay mounted across background transitions', async () => {
  await mount();
  const home = find('child-mode');
  await change('background', 'active');
  expect(find('child-mode')).toBe(home);
  await press('child-mode');
  await press('game-sound_imitation');
  await press('sound-speech');
  const game = find('prompt-picture');
  expect(find('listening')).toBeTruthy();
  await change('background');
  absent('parent-privacy-cover');
  await change('active');
  expect(find('prompt-picture')).toBe(game);
  absent('listening');
  await press('listen-button');
  expect(find('listening')).toBeTruthy();
  absent('pin-key-1');
});

test.each([false, true])('Android permission prompt with actual app leave = %s', async (leave) => {
  Platform.OS = 'android';
  let answer;
  jest.spyOn(PermissionsAndroid, 'request').mockImplementation(() => new Promise((resolve) => { answer = resolve; }));
  await unlock();
  await press('nav-consent');
  await act(async () => tree.root.findByType(PrimaryButton).props.onPress());
  await enter('1234');
  expect(PermissionsAndroid.request).toHaveBeenCalled();
  await change('background');
  expect(find('consent-child')).toBeTruthy();
  if (leave) {
    await act(async () => { DeviceEventEmitter.emit('silentScreenActivityStopped'); });
    expect(find('parent-privacy-cover')).toBeTruthy();
  }
  await change('active');
  await act(async () => answer(PermissionsAndroid.RESULTS.GRANTED));
  if (leave) {
    expect(find('pin-instructions').props.children).toBe(PIN_TEXT.en.autoLocked);
    absent('consent-success');
  } else {
    expect(find('consent-success')).toBeTruthy();
    absent('pin-key-1');
  }
});

test('a signed-out session stays on login after leaving and returning', async () => {
  await unlock();
  await change('background', 'active');
  await enter('1234');
  await press('nav-logout');
  await change('background', 'active');
  expect(find('auth-email')).toBeTruthy();
  absent('pin-key-1');
  absent('nav-account');
});
