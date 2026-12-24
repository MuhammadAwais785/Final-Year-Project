import React from 'react';
import { Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ReactTestRenderer from 'react-test-renderer';
import { LanguageProvider } from '../src/context/LanguageContext';
import { clearLocalPin, createAccountPinStore, migrateLocalPin, savePin } from '../src/modules/m01_onboarding/pinStore';
import ResetPinScreen from '../src/modules/m01_onboarding/ResetPinScreen';

const act = ReactTestRenderer.act;

describe('Account PIN sync & ResetPinScreen (BR-34)', () => {
  const storage = {};

  beforeEach(() => {
    Object.keys(storage).forEach((k) => delete storage[k]);
    AsyncStorage.getItem.mockImplementation(async (k) => (k in storage ? storage[k] : null));
    AsyncStorage.setItem.mockImplementation(async (k, v) => { storage[k] = v; });
    AsyncStorage.removeItem.mockImplementation(async (k) => { delete storage[k]; });
  });

  test('verifies against remote account PIN on a fresh device and caches salted hash locally', async () => {
    const verifyRemotePin = jest.fn(async (pin) => ({ data: { valid: pin === '2468' } }));
    const store = createAccountPinStore({ hasAccountPin: true, verifyRemotePin });

    expect(await store.hasPin()).toBe(true);
    expect(await store.checkPin('2468')).toBe(true);
    expect(verifyRemotePin).toHaveBeenCalledTimes(1);

    verifyRemotePin.mockRejectedValueOnce(new Error('Network Error'));
    expect(await store.checkPin('2468')).toBe(true);
    expect(verifyRemotePin).toHaveBeenCalledTimes(2);
  });

  test('a rejected PIN change never installs the refused PIN locally', async () => {
    const denied = { response: { status: 401, data: { code: 'INVALID_CREDENTIALS' } } };
    const saveRemotePin = jest.fn().mockRejectedValue(denied);
    const store = createAccountPinStore({ saveRemotePin });
    await expect(store.savePin('1357')).rejects.toBe(denied);
    expect(storage['@silent_screen/parent_pin']).toBeUndefined();
    expect(await store.hasPin()).toBe(true); // Require the existing account PIN instead of offering setup.
  });

  test('only an incorrect PIN counts as a failed attempt when checking online', async () => {
    const expired = { response: { status: 401, data: { message: 'Invalid or expired token' } } };
    const verifyRemotePin = jest.fn()
      .mockRejectedValueOnce({ response: { status: 401, data: { code: 'INVALID_CREDENTIALS' } } })
      .mockRejectedValueOnce(expired);
    const store = createAccountPinStore({ hasAccountPin: true, verifyRemotePin });
    expect(await store.checkPin('1111')).toBe(false);
    await expect(store.checkPin('1111')).rejects.toBe(expired);
  });

  test('savePin keeps working offline if server sync fails', async () => {
    const saveRemotePin = jest.fn().mockRejectedValue(new Error('Network Error'));
    const store = createAccountPinStore({ guardianId: 'one', saveRemotePin, syncRemotePin: saveRemotePin });

    await store.savePin('1357');
    expect(await store.checkPin('1357')).toBe(true);
    expect(await store.checkPin('1358')).toBe(false);
  });

  test('offline setup survives logout for its owner and sync sends only one salted record', async () => {
    const saveRemotePin = jest.fn().mockRejectedValue(new Error('Network Error'));
    const store = createAccountPinStore({ guardianId: 'one', saveRemotePin });
    await store.savePin('0246');
    await store.saveLockState({ failedAttempts: 1, lockedUntil: null });
    await clearLocalPin('one');
    const other = createAccountPinStore({ guardianId: 'two' });
    expect(await other.hasPin()).toBe(false);
    expect((await other.loadLockState()).failedAttempts).toBe(0);
    const syncRemotePin = jest.fn().mockResolvedValue({
      data: { guardian: { id: 'one', hasPin: true, pinVersion: 'v1' } },
    });
    const onStatus = jest.fn();
    const restored = createAccountPinStore({ guardianId: 'one', syncRemotePin, onStatus });
    expect(await restored.hasPin()).toBe(true);
    expect((await restored.loadLockState()).failedAttempts).toBe(1);
    await Promise.all([restored.refresh(), restored.syncPending()]);
    await restored.refresh();
    expect(syncRemotePin).toHaveBeenCalledTimes(1);
    expect(syncRemotePin).toHaveBeenCalledWith({
      guardianId: 'one', salt: expect.any(String), hash: expect.stringMatching(/^[a-f0-9]{64}$/), c: 500,
    });
    expect(onStatus).toHaveBeenLastCalledWith('synced');
    await clearLocalPin('one');
    expect(await createAccountPinStore({ guardianId: 'one' }).hasPin()).toBe(false);
  });

  test('a conflicting setup discards the offline PIN and requires the account PIN', async () => {
    const offline = new Error('Network Error');
    const onStatus = jest.fn();
    const verifyRemotePin = jest.fn().mockRejectedValueOnce(offline)
      .mockResolvedValueOnce({ data: { valid: true, pinVersion: 'current' } });
    const store = createAccountPinStore({
      guardianId: 'one', onStatus, verifyRemotePin,
      saveRemotePin: jest.fn().mockRejectedValue(offline),
      syncRemotePin: jest.fn().mockRejectedValue({ response: { status: 409, data: { code: 'PIN_CHANGED' } } }),
    });
    await store.savePin('1357');
    await store.refresh();
    expect(onStatus).toHaveBeenLastCalledWith('changed');
    expect(await store.hasPin()).toBe(true);
    await expect(store.checkPin('1357')).rejects.toThrow('Network Error');
    expect(await store.checkPin('2468')).toBe(true);
  });

  test('a rejected cached PIN cannot unlock again offline after a remote reset', async () => {
    const offline = new Error('Network Error');
    const verifyRemotePin = jest.fn()
      .mockResolvedValueOnce({ data: { valid: true, pinVersion: 'one' } })
      .mockRejectedValueOnce({ response: { status: 401, data: { code: 'INVALID_CREDENTIALS' } } })
      .mockRejectedValueOnce(offline)
      .mockResolvedValueOnce({ data: { valid: true, pinVersion: 'two' } })
      .mockRejectedValueOnce(offline);
    const store = createAccountPinStore({ guardianId: 'one', hasAccountPin: true, verifyRemotePin });
    expect(await store.checkPin('2468')).toBe(true);
    expect(await store.checkPin('2468')).toBe(false);
    await expect(store.checkPin('2468')).rejects.toThrow('Network Error');
    expect(await store.checkPin('9876')).toBe(true);
    expect(await store.checkPin('9876')).toBe(true);
  });

  test('refresh invalidates an old offline cache after a PIN change on another phone', async () => {
    const onStatus = jest.fn();
    const verifyRemotePin = jest.fn().mockResolvedValueOnce({ data: { valid: true, pinVersion: 'old' } })
      .mockRejectedValueOnce(new Error('Network Error'));
    const store = createAccountPinStore({
      guardianId: 'one', hasAccountPin: true, verifyRemotePin, onStatus,
      readRemoteAccount: async () => ({ data: { guardian: { id: 'one', hasPin: true, pinVersion: 'new' } } }),
    });
    await store.checkPin('2468');
    await store.refresh(true);
    expect(onStatus).toHaveBeenLastCalledWith('changed');
    await expect(store.checkPin('2468')).rejects.toThrow('Network Error');
  });

  test('a legacy unsynced record is scoped to the restored account and removed on deletion', async () => {
    await savePin('5555');
    await migrateLocalPin({ id: 'one', hasPin: false });
    expect(storage['@silent_screen/parent_pin']).toBeUndefined();
    expect(JSON.parse(storage['@silent_screen/parent_pin/one']).pending).toBe(true);
    await clearLocalPin('one', true);
    expect(storage['@silent_screen/parent_pin/one']).toBeUndefined();
  });

  test('ResetPinScreen validates inputs, shows 401 password error, and resets PIN on success', async () => {
    const resetWithPassword = jest
      .fn()
      .mockRejectedValueOnce({ response: { status: 401 } })
      .mockResolvedValueOnce(undefined);
    const onResetSuccess = jest.fn();

    let tree;
    await act(async () => {
      tree = ReactTestRenderer.create(
        <LanguageProvider>
          <ResetPinScreen store={{ resetWithPassword }} onResetSuccess={onResetSuccess} />
        </LanguageProvider>,
      );
    });

    const root = tree.root;
    const texts = () => root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

    await act(async () => {
      root.findByProps({ testID: 'reset-pin-submit' }).props.onPress();
    });
    expect(resetWithPassword).not.toHaveBeenCalled();
    expect(texts()).toContain('Please enter your account password.');

    await act(async () => {
      root.findByProps({ testID: 'reset-password' }).props.onChangeText('WrongPass!');
      root.findByProps({ testID: 'reset-new-pin' }).props.onChangeText('9999');
      root.findByProps({ testID: 'reset-confirm-pin' }).props.onChangeText('9999');
    });
    await act(async () => {
      await root.findByProps({ testID: 'reset-pin-submit' }).props.onPress();
    });
    expect(texts()).toContain('Incorrect account password.');

    await act(async () => {
      root.findByProps({ testID: 'reset-password' }).props.onChangeText('Password123!');
    });
    await act(async () => {
      await root.findByProps({ testID: 'reset-pin-submit' }).props.onPress();
    });
    expect(resetWithPassword).toHaveBeenLastCalledWith({ password: 'Password123!', newPin: '9999' });
    expect(onResetSuccess).toHaveBeenCalledTimes(1);
  });

  test('a server 429 saves the lock locally and the check fails (audit F50)', async () => {
    const until = new Date(Date.now() + 600000).toISOString();
    const verifyRemotePin = jest.fn().mockRejectedValue({ response: { status: 429, data: { lockedUntil: until } } });
    const store = createAccountPinStore({ hasAccountPin: true, verifyRemotePin });
    expect(await store.checkPin('1111')).toBe(false);
    expect(await store.loadLockState()).toEqual({ failedAttempts: 0, lockedUntil: Date.parse(until) });
  });

  test('a network error is thrown to the screen, not turned into a wrong PIN', async () => {
    const verifyRemotePin = jest.fn().mockRejectedValue(new Error('Network Error'));
    const store = createAccountPinStore({ hasAccountPin: true, verifyRemotePin });
    await expect(store.checkPin('1111')).rejects.toThrow('Network Error');
  });
});
