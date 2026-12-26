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

  test('setup is blocked offline and no PIN is saved or queued after a failed request', async () => {
    const offline = new Error('Network Error');
    const readRemoteAccount = jest.fn().mockRejectedValueOnce(offline)
      .mockResolvedValue({ data: { guardian: { id: 'one', hasPin: false } } });
    const saveRemotePin = jest.fn().mockRejectedValue(offline);
    const store = createAccountPinStore({ guardianId: 'one', readRemoteAccount, saveRemotePin });
    await expect(store.hasPin()).rejects.toThrow('Network Error');
    expect(await store.hasPin()).toBe(false);
    await expect(store.savePin('0246')).rejects.toThrow('Network Error');
    expect(await store.checkPin('0246')).toBe(false);
    await store.refresh(true);
    expect(saveRemotePin).toHaveBeenCalledTimes(1);
    expect(storage['@silent_screen/parent_pin/one']).toBeUndefined();
  });

  test('only a confirmed save for the correct guardian enables offline unlock', async () => {
    const offline = new Error('Network Error');
    const saveRemotePin = jest.fn()
      .mockResolvedValueOnce({ data: {} })
      .mockResolvedValueOnce({ data: { guardian: { id: 'other', hasPin: true } } })
      .mockResolvedValueOnce({ data: { guardian: { id: 'one', hasPin: true, pinVersion: 'v1' } } })
      .mockRejectedValueOnce(offline);
    const store = createAccountPinStore({
      guardianId: 'one', saveRemotePin, verifyRemotePin: jest.fn().mockRejectedValue(offline),
    });
    await expect(store.savePin('0246')).rejects.toThrow('not confirmed');
    await expect(store.savePin('0246')).rejects.toThrow('not confirmed');
    expect(storage['@silent_screen/parent_pin/one']).toBeUndefined();
    await store.savePin('0246');
    expect(await store.hasPin()).toBe(true);
    await expect(store.resetWithPassword({ password: 'password', newPin: '1111' })).rejects.toThrow('Network Error');
    expect(await store.checkPin('0246')).toBe(true);
    expect(await store.checkPin('1111')).toBe(false);
    await store.saveLockState({ failedAttempts: 1, lockedUntil: null });
    const other = createAccountPinStore({ guardianId: 'two' });
    expect(await other.checkPin('0246')).toBe(false);
    expect((await other.loadLockState()).failedAttempts).toBe(0);
    await clearLocalPin('one');
    expect(storage['@silent_screen/parent_pin/one']).toBeUndefined();
  });

  test('setup switches to verification if a second phone already set a PIN', async () => {
    const saveRemotePin = jest.fn();
    const store = createAccountPinStore({
      guardianId: 'one', saveRemotePin,
      readRemoteAccount: async () => ({ data: { guardian: { id: 'one', hasPin: true } } }),
    });
    expect(await store.hasPin()).toBe(true);
    await expect(store.savePin('1357')).rejects.toThrow('unavailable');
    expect(saveRemotePin).not.toHaveBeenCalled();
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

  test('discards previous offline-only PINs and preserves a confirmed legacy cache', async () => {
    await savePin('5555');
    await migrateLocalPin({ id: 'one', hasPin: false });
    expect(storage['@silent_screen/parent_pin']).toBeUndefined();
    expect(storage['@silent_screen/parent_pin/one']).toBeUndefined();
    await savePin('5555');
    await migrateLocalPin({ id: 'one', hasPin: true });
    expect(JSON.parse(storage['@silent_screen/parent_pin/one']).hash).toBeDefined();
    await clearLocalPin('one', true);
    expect(storage['@silent_screen/parent_pin/one']).toBeUndefined();
  });

  test('ResetPinScreen validates inputs, shows 401 password error, and resets PIN on success', async () => {
    const resetWithPassword = jest
      .fn()
      .mockRejectedValueOnce({ response: { status: 401 } })
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockRejectedValueOnce({ response: { status: 503 } })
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
    expect(root.findByProps({ testID: 'reset-password' }).props.error).toBe('Incorrect account password.');
    expect(root.findAllByProps({ testID: 'reset-error-banner' })).toHaveLength(0);

    await act(async () => {
      root.findByProps({ testID: 'reset-password' }).props.onChangeText('Password123!');
    });
    await act(async () => {
      await root.findByProps({ testID: 'reset-pin-submit' }).props.onPress();
    });
    expect(root.findByProps({ testID: 'reset-error-banner' })).toBeTruthy();
    expect(texts()).toContain('Try again');
    expect(onResetSuccess).not.toHaveBeenCalled();
    await act(async () => { await root.findByProps({ testID: 'reset-pin-submit' }).props.onPress(); });
    expect(texts()).toContain('We couldn’t update your PIN. Please try again in a moment.');
    expect(onResetSuccess).not.toHaveBeenCalled();
    await act(async () => { await root.findByProps({ testID: 'reset-pin-submit' }).props.onPress(); });
    expect(resetWithPassword).toHaveBeenLastCalledWith({ password: 'Password123!', newPin: '9999' });
    expect(onResetSuccess).toHaveBeenCalledTimes(1);
  });

  test('Urdu reset keeps both PINs hidden and clears a mismatch when the new PIN changes', async () => {
    const resetWithPassword = jest.fn();
    let tree;
    await act(async () => {
      tree = ReactTestRenderer.create(<ResetPinScreen language="ur" store={{ resetWithPassword }} />);
    });
    const props = (testID) => tree.root.findByProps({ testID }).props;
    const toggle = () => props('reset-toggle-password');
    try {
      expect(toggle().accessibilityLabel).toBe('پاس ورڈ دکھائیں');
      await act(async () => { toggle().onPress(); });
      expect(toggle().accessibilityLabel).toBe('پاس ورڈ چھپائیں');
      expect(props('reset-password').secureTextEntry).toBe(false);
      for (const field of ['reset-new-pin', 'reset-confirm-pin']) {
        expect(props(field)).toMatchObject({ secureTextEntry: true, keyboardType: 'number-pad', maxLength: 4 });
      }
      await act(async () => {
        props('reset-password').onChangeText('sample');
        props('reset-new-pin').onChangeText('1x2345');
        props('reset-confirm-pin').onChangeText('5678');
      });
      expect(props('reset-new-pin').value).toBe('1234');
      await act(async () => props('reset-pin-submit').onPress());
      expect(props('reset-password').secureTextEntry).toBe(true);
      expect(props('reset-confirm-pin').error).toBe('دونوں پن ایک جیسے نہیں ہیں۔');
      await act(async () => { props('reset-new-pin').onChangeText('5678'); });
      expect(props('reset-confirm-pin').error).toBeUndefined();
      expect(resetWithPassword).not.toHaveBeenCalled();
    } finally {
      await act(async () => tree.unmount());
    }
  });

  test('the keyboard and Update PIN button share one pending request and show the rate limit', async () => {
    let rejectRequest;
    const resetWithPassword = jest.fn(() => new Promise((resolve, reject) => { rejectRequest = reject; }));
    const onResetSuccess = jest.fn();
    let tree;
    await act(async () => {
      tree = ReactTestRenderer.create(
        <ResetPinScreen store={{ resetWithPassword }} onResetSuccess={onResetSuccess} />,
      );
    });
    const props = (testID) => tree.root.findByProps({ testID }).props;
    try {
      await act(async () => {
        props('reset-password').onChangeText('sample');
        props('reset-new-pin').onChangeText('5678');
        props('reset-confirm-pin').onChangeText('5678');
      });
      let request;
      await act(async () => {
        request = props('reset-confirm-pin').onSubmitEditing();
        props('reset-pin-submit').onPress();
      });
      expect(resetWithPassword).toHaveBeenCalledTimes(1);
      expect(props('reset-password').editable).toBe(false);
      expect(props('reset-toggle-password').disabled).toBe(true);
      expect(props('reset-pin-submit')).toMatchObject({ disabled: true, title: 'Updating…' });
      await act(async () => {
        rejectRequest({ response: { status: 429 } });
        await request;
      });
      expect(tree.root.findAllByType(Text).map((node) => node.props.children))
        .toContain('Too many attempts. Please wait a few minutes and try again.');
      expect(props('reset-pin-submit').disabled).toBe(false);
      expect(onResetSuccess).not.toHaveBeenCalled();
    } finally {
      await act(async () => tree.unmount());
    }
  });

  test('a server 429 saves the lock locally and the check fails (audit F50)', async () => {
    const until = new Date(Date.now() + 600000).toISOString();
    const verifyRemotePin = jest.fn().mockRejectedValue({ response: { status: 429, data: { lockedUntil: until } } });
    const store = createAccountPinStore({ hasAccountPin: true, verifyRemotePin });
    expect(await store.checkPin('1111')).toBe(false);
    expect(await store.loadLockState()).toEqual({ failedAttempts: 0, lockedUntil: Date.parse(until) });
  });

  test('a general request limit does not start a PIN lockout', async () => {
    const limited = { response: { status: 429, data: { message: 'Too many requests' } } };
    const verifyRemotePin = jest.fn().mockRejectedValue(limited);
    const store = createAccountPinStore({ hasAccountPin: true, verifyRemotePin });
    await expect(store.checkPin('1111')).rejects.toBe(limited);
    expect(await store.loadLockState()).toEqual({ failedAttempts: 0, lockedUntil: null });
  });

  test('a network error is thrown to the screen, not turned into a wrong PIN', async () => {
    const verifyRemotePin = jest.fn().mockRejectedValue(new Error('Network Error'));
    const store = createAccountPinStore({ hasAccountPin: true, verifyRemotePin });
    await expect(store.checkPin('1111')).rejects.toThrow('Network Error');
  });
});
