import React from 'react';
import { AccessibilityInfo, BackHandler, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ReactTestRenderer, { act } from 'react-test-renderer';
import App from '../App';
import { LANGUAGE_KEY } from '../src/context/LanguageContext';
import { WELCOME_KEY } from '../src/modules/m01_onboarding/welcomeStore';

let tree;
let storage;
let backPress;
const find = (testID) => tree.root.findByProps({ testID });
const absent = (testID) => expect(tree.root.findAllByProps({ testID })).toHaveLength(0);
const press = async (testID) => act(async () => { find(testID).props.onPress(); });
const launch = async () => act(async () => { tree = ReactTestRenderer.create(<App />); });

beforeEach(() => {
  jest.useFakeTimers();
  storage = {};
  AsyncStorage.getItem.mockImplementation(async (key) => storage[key] ?? null);
  AsyncStorage.setItem.mockImplementation(async (key, value) => { storage[key] = value; });
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((event, listener) => {
    if (event === 'hardwareBackPress') backPress = listener;
    return { remove: jest.fn() };
  });
});

afterEach(async () => {
  await act(async () => tree?.unmount());
  jest.restoreAllMocks();
  jest.clearAllTimers();
  jest.useRealTimers();
});

test('first launch shows three illustrated pages, then opens the registration form directly', async () => {
  await launch();
  absent('auth-email');
  absent('welcome-back');
  expect(find('welcome-progress').props.accessibilityLabel).toBe('Page 1 of 3');
  // The illustration must not expand the page to the PNG’s intrinsic height.
  const art = find('welcome-art');
  const layer = art.findAll((node) => StyleSheet.flatten(node.props.style)?.position === 'absolute');
  expect(layer.some((node) => StyleSheet.flatten(node.props.style).bottom === 0)).toBe(true);
  await press('welcome-next');
  expect(find('welcome-progress').props.accessibilityLabel).toBe('Page 2 of 3');
  expect(find('welcome-back').parent.findByProps({ testID: 'welcome-language' })).toBeTruthy();
  await press('welcome-back');
  expect(find('welcome-progress').props.accessibilityLabel).toBe('Page 1 of 3');
  await press('welcome-next');
  await press('welcome-next');
  expect(find('welcome-progress').props.accessibilityLabel).toBe('Page 3 of 3');
  absent('welcome-skip');
  expect(storage[WELCOME_KEY]).toBeUndefined();
  await press('welcome-register');
  expect(find('auth-name')).toBeTruthy();
  expect(tree.root.findByProps({ children: 'Create a parent account to get started.' })).toBeTruthy();
  expect(find('auth-confirm-password')).toBeTruthy();
  absent('welcome-screen');
  expect(storage[WELCOME_KEY]).toBe('1');
  await act(async () => tree.unmount());
  await launch();
  expect(find('auth-email')).toBeTruthy();
  absent('auth-name');
  absent('welcome-screen');
});

test('Urdu keeps the current page, supports hardware back and continues to sign in', async () => {
  await launch();
  await press('welcome-next');
  await press('welcome-language');
  expect(storage[LANGUAGE_KEY]).toBe('ur');
  expect(find('welcome-progress').props.accessibilityLabel).toBe('صفحہ 2 از 3');
  await act(async () => { expect(backPress()).toBe(true); });
  expect(find('welcome-progress').props.accessibilityLabel).toBe('صفحہ 1 از 3');
  await press('welcome-next');
  await press('welcome-next');
  await press('welcome-login');
  expect(find('auth-email').props.language).toBe('ur');
  absent('auth-name');
});

test('skip remembers the choice and the login page can replay the introduction', async () => {
  await launch();
  await press('welcome-skip');
  expect(storage[WELCOME_KEY]).toBe('1');
  await press('view-intro');
  expect(find('welcome-progress').props.accessibilityLabel).toBe('Page 1 of 3');
  await press('welcome-skip');
  expect(find('auth-email')).toBeTruthy();
  absent('auth-name');
});

test('a failed preference write still lets a parent reach the login form', async () => {
  AsyncStorage.setItem.mockRejectedValueOnce(new Error('no space'));
  await launch();
  await press('welcome-skip');
  expect(find('auth-email')).toBeTruthy();
  absent('welcome-screen');
});

test('a failed preference read never traps a parent on the launch screen', async () => {
  AsyncStorage.getItem.mockImplementation(async (key) => {
    if (key === WELCOME_KEY) throw new Error('unavailable');
    return null;
  });
  await launch();
  expect(find('auth-email')).toBeTruthy();
  expect(find('view-intro')).toBeTruthy();
});
