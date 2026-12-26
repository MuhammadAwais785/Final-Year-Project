import React from 'react';
import { AppState, Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Renderer from 'react-test-renderer';
import { fs } from 'react-native-blob-util';
import App from '../App';
import { api } from '../src/api/client';
import PrimaryButton from '../src/components/PrimaryButton';
import { ParentLoading } from '../src/components/ParentPage';
import ScreenHeader from '../src/components/ScreenHeader';
import { AUTH_PROFILES_KEY, AUTH_SESSION_KEY } from '../src/modules/m01_onboarding/authStore';
import { saveConsent } from '../src/modules/m01_onboarding/consentStore';
import { getGoals } from '../src/modules/m01_onboarding/goalsStore';
import { beginSetup, finishSetup, needsSetup, readSetup } from '../src/modules/m01_onboarding/setupStore';
import { LANGUAGE_KEY } from '../src/context/LanguageContext';
import { SETUP_TEXT } from '../src/modules/m01_onboarding/setupText';

jest.mock('../src/modules/m08_sync/syncService', () => ({ syncWithRetry: jest.fn() }));
jest.mock('../src/utils/permissions', () => ({
  hasMicrophonePermission: jest.fn(async () => true),
  requestMicrophone: jest.fn(async () => 'granted'),
}));

const parent = { id: 'p', hasPin: true, pinVersion: 'v1' };
const child = { guardian: 'p', _id: 'new', name: 'Sara', language: 'en', age: 5 };
const { act } = Renderer;
const originalState = AppState.currentState;
let tree;
let storage;
let profiles;
let guardian;
const find = (testID) => tree.root.findByProps({ testID });
const missing = (testID) => expect(tree.root.findAllByProps({ testID })).toHaveLength(0);
const press = async (testID) => act(async () => { find(testID).props.onPress(); });
const submit = async () => act(async () => { await tree.root.findByType(PrimaryButton).props.onPress(); });
const launch = async () => act(async () => { tree = Renderer.create(<App />); });
const stop = async () => act(async () => { tree?.unmount(); tree = null; });
const pin = async () => {
  for (const digit of '1234') await press(`pin-key-${digit}`);
  await act(async () => { jest.advanceTimersByTime(1); });
};
const consent = async () => { await submit(); await pin(); };

beforeEach(() => {
  AppState.currentState = 'active';
  jest.useFakeTimers();
  jest.clearAllMocks();
  guardian = { ...parent };
  profiles = [];
  storage = { [AUTH_SESSION_KEY]: JSON.stringify({ guardian, token: 'test' }) };
  AsyncStorage.getItem.mockImplementation(async (key) => storage[key] ?? null);
  AsyncStorage.setItem.mockImplementation(async (key, value) => { storage[key] = value; });
  AsyncStorage.removeItem.mockImplementation(async (key) => { delete storage[key]; });
  AsyncStorage.getAllKeys.mockImplementation(async () => Object.keys(storage));
  AsyncStorage.removeMany.mockImplementation(async (keys) => { for (const key of keys) delete storage[key]; });
  jest.spyOn(api, 'get').mockImplementation(async (path) => {
    if (path === '/auth/me') return { data: { guardian } };
    if (path === '/profiles') return { data: profiles };
    throw new Error('Network Error');
  });
  jest.spyOn(api, 'put').mockImplementation(async (path) => {
    if (path !== '/auth/pin') throw new Error('Unexpected request');
    guardian = parent;
    return { data: { guardian } };
  });
  jest.spyOn(api, 'post').mockImplementation(async (path) => {
    if (path === '/auth/pin/verify') return { data: { valid: true, pinVersion: 'v1' } };
    if (path === '/profiles') {
      profiles = [...profiles, child];
      return { data: child };
    }
    throw new Error('Unexpected request');
  });
});
afterEach(async () => {
  AppState.currentState = originalState;
  await stop();
  jest.restoreAllMocks();
  jest.clearAllTimers();
  jest.useRealTimers();
});

async function addProfile() {
  await press('setup-start');
  await act(async () => {
    find('child-name').props.onChangeText(child.name);
    find('option-5').props.onPress();
    find('option-en').props.onPress();
  });
  await submit();
}

async function openEditor() {
  profiles = [{ ...child, updatedAt: '2026-11-01T00:00:00Z' }, { ...child, _id: 'other', name: 'Ali' }];
  await launch();
  await press('parent-portal');
  await pin();
  await press('manage-child');
}

test('editing an existing child sends only changed fields with the original version and updates the cache', async () => {
  const patch = jest.spyOn(api, 'patch').mockImplementation(async () => {
    profiles[0] = { ...profiles[0], name: 'Sana', updatedAt: '2026-11-02T00:00:00Z' };
    return { data: profiles[0] };
  });
  await openEditor();
  await act(async () => { find('child-name').props.onChangeText('Sana'); });
  await submit();
  expect(patch).toHaveBeenCalledWith('/profiles/new', { name: 'Sana', expectedUpdatedAt: '2026-11-01T00:00:00Z' });
  expect(JSON.parse(storage[AUTH_PROFILES_KEY]).map((p) => p.name)).toEqual(['Sana', 'Ali']);
  expect(find('manage-child')).toBeTruthy();
});

test('a rejected PIN keeps all data, then confirmed deletion cleans only the selected child', async () => {
  const remove = jest.spyOn(api, 'delete')
    .mockRejectedValueOnce({ response: { status: 401, data: { code: 'INVALID_CREDENTIALS', attemptsLeft: 4 } } })
    .mockImplementationOnce(async () => {
      profiles = profiles.slice(1);
      return { data: { deleted: true, id: child._id } };
    });
  const key = '@silent_screen/goals/';
  storage[key + child._id] = '[]';
  storage[key + 'other'] = '[]';
  fs.ls.mockResolvedValueOnce(['progress-report-new_week.pdf', 'progress-report-other_week.pdf']);
  await openEditor();
  await press('review-child-delete');
  await press('confirm-child-delete');
  expect(remove).not.toHaveBeenCalled();
  for (const digit of '6789') await press('pin-key-' + digit);
  await act(async () => { jest.advanceTimersByTime(1); });
  expect(remove).toHaveBeenCalledTimes(1);
  expect(JSON.parse(storage[AUTH_PROFILES_KEY])).toHaveLength(2);
  expect(storage[key + 'new']).toBe('[]');
  expect(fs.unlink).not.toHaveBeenCalled();
  await pin();
  expect(remove).toHaveBeenLastCalledWith('/profiles/new/confirmed', {
    data: { pin: '1234', expectedUpdatedAt: '2026-11-01T00:00:00Z' },
  });
  expect(JSON.parse(storage[AUTH_PROFILES_KEY]).map((p) => p._id)).toEqual(['other']);
  expect(storage[key + 'new']).toBeUndefined();
  expect(storage[key + 'other']).toBe('[]');
  expect(fs.unlink).toHaveBeenCalledTimes(1);
  expect(fs.unlink).toHaveBeenCalledWith('/mock/cache/progress-report-new_week.pdf');
  expect(find('manage-child')).toBeTruthy();
});

test('first account creates a PIN, profile and consent, explicitly skips screening and starts Child Mode', async () => {
  guardian = { id: parent.id, hasPin: false };
  storage[AUTH_SESSION_KEY] = JSON.stringify({ guardian, token: 'test' });
  await launch();
  missing('setup-start');
  await pin();
  await pin();
  await addProfile();
  expect(await needsSetup(child._id)).toBe(true);
  expect(JSON.parse(storage[AUTH_PROFILES_KEY])).toEqual([child]);
  await consent();
  await press('setup-skip');
  expect(await readSetup(child._id)).toMatchObject({ step: 'goals', skipped: true });
  await press('skill-naming_objects');
  expect(find('save-goals').props.disabled).toBe(true);
  await press('skill-naming_animals');
  await press('save-goals');
  expect((await getGoals(child._id))).toHaveLength(3);
  expect(await needsSetup(child._id)).toBe(false);
  await press('setup-play');
  expect(find('game-object_naming')).toBeTruthy();
  expect(find('game-object_naming').props.badgeLabel).toContain('Try this');
  missing('nav-account');
  await stop();
  await launch();
  expect(find('child-mode')).toBeTruthy();
  missing('pin-key-1');
});

test('resume after a restart requires the PIN, keeps answers and offers goals after results', async () => {
  profiles = [child];
  storage[LANGUAGE_KEY] = 'ur';
  await beginSetup(child._id);
  await saveConsent(child._id, { audioLocalAllowed: true });
  await launch();
  await pin();
  expect(find('setup-screening').props.title).toBe(SETUP_TEXT.ur.startCheck);
  await press('setup-screening');
  const say = async () => {
    await press('screening-start');
    await act(async () => { await jest.advanceTimersByTimeAsync(1600); });
  };
  await say();
  expect(tree.root.findAllByType(Text).map((n) => n.props.children)).toContain('ٹاسک 2 از 20');
  expect(JSON.parse(storage['@silent_screen/baseline/new/in_progress'] || 'null')?.responses).toHaveLength(1);
  await press('save-later');
  expect(find('setup-resume')).toBeTruthy();
  await stop();
  api.get.mockRejectedValue(new Error('Network Error'));
  api.post.mockRejectedValue(new Error('Network Error'));
  await launch();
  missing('setup-screening');
  await pin();
  expect(find('setup-screening').props.title).toBe(SETUP_TEXT.ur.resumeCheck);
  await press('setup-screening');
  for (let i = 0; i < 19; i++) await say();
  expect(tree.root.findAllByType(Text).map((n) => n.props.children)).toContain('100%');
  expect(find('speech-map')).toBeTruthy();
  await press('close-baseline-results');
  expect(find('target-0').props.value).toBe('20');
  await press('save-goals');
  await press('setup-dashboard');
  expect(await needsSetup(child._id)).toBe(false);
  expect(tree.root.findAllByType(Text).some((item) => item.props.children === child.name)).toBe(true);
});

test('back from setup does not loop, unscreened profiles cannot bypass setup, existing siblings still play', async () => {
  const sibling = { ...child, _id: 'old', name: 'Ali' };
  profiles = [sibling];
  await saveConsent(sibling._id, { audioLocalAllowed: true });
  await launch();
  await press('parent-portal');
  await pin();
  await press('nav-add-child');
  await addProfile();
  await consent();
  await press('setup-later');
  expect(find('setup-resume')).toBeTruthy();
  await act(async () => tree.root.findByType(ScreenHeader).props.onBack());
  await press('child-mode');
  await press('pick-new');
  expect(find('child-permission-notice')).toBeTruthy();
  missing('game-object_naming');
  await press('child-permission-home');
  await press('child-mode');
  await press('pick-old');
  expect(find('game-object_naming')).toBeTruthy();
  expect(await needsSetup('old')).toBe(false);
});

test('declining microphone access pauses setup without implicitly skipping the screening', async () => {
  profiles = [child];
  await beginSetup(child._id);
  await launch();
  await pin();
  await act(async () => find('consent-microphone').props.onValueChange(false));
  await consent();
  missing('setup-screening');
  expect(await readSetup(child._id)).toEqual({ step: 'permissions' });
  await press('setup-resume');
  expect(find('consent-microphone').props.value).toBe(false);
  await act(async () => find('consent-microphone').props.onValueChange(true));
  await consent();
  expect(find('setup-screening').props.title).toBe(SETUP_TEXT.en.startCheck);
});

test('if saving the new profile locally fails, retry never creates a duplicate on the server', async () => {
  await launch();
  await pin();
  const write = AsyncStorage.setItem.getMockImplementation();
  let failed = false;
  AsyncStorage.setItem.mockImplementation(async (key, value) => {
    if (key === AUTH_PROFILES_KEY && !failed) {
      failed = true;
      throw new Error('Storage unavailable');
    }
    return write(key, value);
  });
  await addProfile();
  const retry = tree.root.findByType(ParentLoading);
  expect(retry.props.error).toBe(SETUP_TEXT.en.retry);
  await act(async () => retry.props.onRetry());
  expect(JSON.parse(storage[AUTH_PROFILES_KEY])).toEqual([child]);
  expect(api.post.mock.calls.filter(([path]) => path === '/profiles')).toHaveLength(1);
  expect(find('consent-child').props.children).toBe(child.name);
});

test('an explicit skip survives restart and setup cannot finish without saved goals', async () => {
  profiles = [child];
  await beginSetup(child._id);
  await saveConsent(child._id, { audioLocalAllowed: true });
  expect((await finishSetup(child._id)).step).toBe('screening');
  await launch();
  await pin();
  await press('setup-skip');
  await stop();
  expect((await finishSetup(child._id)).step).toBe('goals');
  expect(await needsSetup(child._id)).toBe(true);
  await launch();
  await pin();
  expect(find('save-goals')).toBeTruthy();
  missing('setup-screening');
});

test('an unavailable profile list does not start a new account setup', async () => {
  api.get.mockRejectedValue(new Error('Network Error'));
  await launch();
  expect(find('parent-portal')).toBeTruthy();
  missing('pin-key-1');
});

test('leaving during setup requires a new PIN check and resumes the same child after unlocking', async () => {
  const listeners = new Set();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((event, callback) => {
    if (event === 'change') listeners.add(callback);
    return { remove: () => listeners.delete(callback) };
  });
  const change = (state) => act(async () => {
    for (const notify of [...listeners]) notify(state);
  });
  await launch();
  await pin();
  await addProfile();
  await change('background');
  expect(find('parent-privacy-cover')).toBeTruthy();
  missing('consent-child');
  await change('active');
  missing('consent-child');
  await pin();
  expect(find('consent-child').props.children).toBe(child.name);
  expect(api.post.mock.calls.filter(([path]) => path === '/profiles')).toHaveLength(1);
});
