import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import PinScreen from '../src/modules/m01_onboarding/PinScreen';
import { PIN_TEXT } from '../src/modules/m01_onboarding/pinText';
import { PIN } from '../src/utils/constants';

const START = 1_000_000;
const mounted = [];
afterEach(() => ReactTestRenderer.act(() => mounted.splice(0).forEach((t) => t.unmount())));

/** In-memory stand-in for the real PIN store. */
function fakeStore({ pin = null, lock = null } = {}) {
  const data = { pin, lock };
  return {
    data,
    hasPin: jest.fn(async () => data.pin !== null),
    savePin: jest.fn(async (p) => { data.pin = p; }),
    checkPin: jest.fn(async (p) => p === data.pin),
    loadLockState: jest.fn(async () => data.lock),
    saveLockState: jest.fn(async (s) => { data.lock = s; }),
  };
}

async function render(store, props = {}) {
  let time = START;
  const now = () => time;
  let tree;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<PinScreen store={store} now={now} {...props} />);
  });
  mounted.push(tree);
  const root = tree.root;
  const type = async (digits) => {
    for (const d of digits) {
      await ReactTestRenderer.act(async () => root.findByProps({ testID: `pin-key-${d}` }).props.onPress());
    }
  };
  const texts = () => root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
  return { root, type, texts, setTime: (t) => { time = t; } };
}

describe('PinScreen first visit: create a PIN (UC-22 alt. flow 1.1)', () => {
  test('asks to create, then confirm, then saves the PIN and unlocks', async () => {
    const store = fakeStore();
    const onUnlocked = jest.fn();
    const { type, texts } = await render(store, { onUnlocked });
    expect(texts()).toContain('Create a parent PIN');
    expect(texts()).toContain(PIN_TEXT.en.createHint);
    await type('1234');
    expect(texts()).toContain('Enter the PIN again');
    expect(texts()).toContain(PIN_TEXT.en.confirmHint);
    await type('1234');
    expect(store.savePin).toHaveBeenCalledWith('1234');
    expect(onUnlocked).toHaveBeenCalledWith('created');
    expect(onUnlocked).toHaveBeenCalledTimes(1);
  });

  test('a different confirmation starts again and saves nothing', async () => {
    const store = fakeStore();
    const { type, texts } = await render(store);
    await type('1234');
    await type('9999');
    expect(texts()).toContain('⚠ The PINs did not match. Please choose a PIN again.');
    expect(texts()).toContain('Create a parent PIN');
    expect(store.savePin).not.toHaveBeenCalled();
  });

  test('a connection loss at confirmation blocks access and requires a fresh account check', async () => {
    const store = fakeStore();
    store.savePin.mockRejectedValueOnce(new Error('Network Error'));
    const onUnlocked = jest.fn();
    const { root, type, texts } = await render(store, { onUnlocked });
    await type('1234');
    await type('1234');
    expect(onUnlocked).not.toHaveBeenCalled();
    expect(root.findAllByProps({ testID: 'pin-key-1' })).toHaveLength(0);
    expect(texts()).toContain(PIN_TEXT.en.interrupted);
    expect(texts()).not.toContain(PIN_TEXT.en.onlineRequired);
    // The server may have completed the first request before the connection dropped.
    store.hasPin.mockResolvedValueOnce(true);
    await ReactTestRenderer.act(async () => root.findByProps({ testID: 'pin-setup-retry' }).props.onPress());
    expect(texts()).toContain('Enter Parent PIN');
    expect(store.savePin).toHaveBeenCalledTimes(1);
    expect(onUnlocked).not.toHaveBeenCalled();
  });

  test('a failed save in confirm mode says the PIN was not saved and keeps the keypad working', async () => {
    const store = fakeStore();
    store.savePin = jest.fn().mockRejectedValueOnce(new Error('disk full'));
    const onUnlocked = jest.fn();
    const { type, texts } = await render(store, { onUnlocked });
    await type('1234');
    await type('1234');
    expect(texts()).toContain('⚠ Could not save the PIN. Please try again.');
    expect(texts()).not.toContain('⚠ Could not check the PIN. Check the internet and try again.');
    expect(onUnlocked).not.toHaveBeenCalled();
    await type('1234');
    expect(store.savePin).toHaveBeenCalledTimes(2);
    expect(onUnlocked).toHaveBeenCalledTimes(1);
  });

  test.each(['en', 'ur'])('shows a connection notice before setup in %s', async (language) => {
    const store = fakeStore();
    store.hasPin.mockRejectedValueOnce(new Error('Network Error'));
    const { texts, root } = await render(store, { language });
    expect(texts()).toContain(PIN_TEXT[language].onlineRequired);
    expect(root.findByProps({ testID: 'pin-setup-retry' }).props.title).toBe(PIN_TEXT[language].retry);
    expect(root.findAllByProps({ testID: 'pin-dot' })).toHaveLength(0);
  });

  test('a server failure during setup does not blame the internet connection', async () => {
    const store = fakeStore();
    store.hasPin.mockRejectedValueOnce({ response: { status: 503 } });
    const { texts } = await render(store);
    expect(texts()).toContain(PIN_TEXT.en.checkFailed);
    expect(texts()).not.toContain(PIN_TEXT.en.connect);
  });

  test('does not offer "Forgot PIN" before a PIN exists', async () => {
    const { texts } = await render(fakeStore(), { onForgotPin: jest.fn() });
    expect(texts()).not.toContain(PIN_TEXT.en.forgot);
  });
});

describe('PinScreen verify (UC-23, BR-34)', () => {
  test('the correct PIN unlocks and clears the wrong-PIN count', async () => {
    const store = fakeStore({ pin: '2468', lock: { failedAttempts: 2, lockedUntil: null } });
    const onUnlocked = jest.fn();
    const { type, texts } = await render(store, { onUnlocked });
    expect(texts()).toContain('Enter Parent PIN');
    await type('2468');
    expect(onUnlocked).toHaveBeenCalledTimes(1);
    expect(store.data.lock).toEqual({ failedAttempts: 0, lockedUntil: null });
  });

  test('a wrong PIN shows the attempts left in English only and clears the dots', async () => {
    const store = fakeStore({ pin: '2468' });
    const { type, texts, root } = await render(store);
    await type('1111');
    expect(texts()).toContain('⚠ Incorrect PIN. 4 attempts left.');
    expect(texts().some((t) => /[؀-ۿ]/.test(t))).toBe(false);
    expect(root.findByProps({ accessibilityLabel: `0 of ${PIN.LENGTH} digits entered` })).toBeDefined();
  });

  test('5 wrong PINs lock the keypad, even for the right PIN, until the lock ends', async () => {
    const store = fakeStore({ pin: '2468' });
    const onUnlocked = jest.fn();
    const { type, texts, root, setTime } = await render(store, { onUnlocked });
    for (let i = 0; i < PIN.MAX_ATTEMPTS; i++) await type('1111');
    expect(texts()).toContain('⚠ Too many tries. Try again in 5 min.');
    expect(root.findByProps({ testID: 'pin-key-2' }).props.disabled).toBe(true);
    await type('2468');
    expect(onUnlocked).not.toHaveBeenCalled();
    expect(store.data.lock.lockedUntil).toBe(START + PIN.LOCK_MS);

    setTime(START + PIN.LOCK_MS);
    await ReactTestRenderer.act(async () => new Promise((r) => setTimeout(r, 1100)));
    expect(root.findByProps({ testID: 'pin-key-2' }).props.disabled).toBe(false);
    await type('2468');
    expect(onUnlocked).toHaveBeenCalledTimes(1);
  });

  test('stays locked after the app is reopened (lock state is loaded from the store)', async () => {
    const store = fakeStore({ pin: '2468', lock: { failedAttempts: 0, lockedUntil: START + 60_000 } });
    const { texts, root } = await render(store);
    expect(texts()).toContain('⚠ Too many tries. Try again in 1 min.');
    expect(root.findByProps({ testID: 'pin-key-5' }).props.disabled).toBe(true);
  });

  test('Delete removes the last digit', async () => {
    const store = fakeStore({ pin: '2468' });
    const { type, root } = await render(store);
    await type('24');
    await ReactTestRenderer.act(async () => root.findByProps({ testID: 'pin-key-delete' }).props.onPress());
    expect(root.findByProps({ accessibilityLabel: `1 of ${PIN.LENGTH} digits entered` })).toBeDefined();
    expect(store.checkPin).not.toHaveBeenCalled();
  });

  test('a retry clears the warning and announces only the entered digit count', async () => {
    const { root, type, texts } = await render(fakeStore({ pin: '2468' }));
    await type('1111');
    expect(root.findByProps({ testID: 'pin-message' }).props.accessibilityLiveRegion).toBe('polite');
    await type('24');
    expect(root.findAllByProps({ testID: 'pin-message' })).toHaveLength(0);
    expect(root.findByProps({ testID: 'pin-instructions' }).props.children).toBe(PIN_TEXT.en.subtitle);
    expect(root.findByProps({ testID: 'pin-progress' }).props.accessibilityLabel).toBe('2 of 4 digits entered');
    expect(texts()).not.toContain('24');
    const dots = root.findAll((node) => typeof node.type === 'string' && node.props.testID === 'pin-dot');
    expect(dots).toHaveLength(PIN.LENGTH);
  });

  test('Forgot PIN and Back call their handlers', async () => {
    const onForgotPin = jest.fn();
    const onBack = jest.fn();
    const { root } = await render(fakeStore({ pin: '2468' }), { onForgotPin, onBack });
    ReactTestRenderer.act(() => root.findByProps({ accessibilityRole: 'link' }).props.onPress());
    ReactTestRenderer.act(() => root.findByProps({ accessibilityLabel: 'Back' }).props.onPress());
    expect(onForgotPin).toHaveBeenCalled();
    expect(onBack).toHaveBeenCalled();
  });
});

describe('PinScreen server lock and network errors (UC-23, BR-34)', () => {
  test('uses the remaining account attempts and clears the warning when typing again', async () => {
    const store = fakeStore({ pin: '1234' });
    store.checkPin.mockImplementationOnce(async (_, report) => {
      report(1);
      return false;
    });
    const { type, texts } = await render(store);
    await type('9999');
    expect(texts()).toContain('⚠ Incorrect PIN. 1 attempt left.');
    await type('1');
    expect(texts()).not.toContain('⚠ Incorrect PIN. 1 attempt left.');
  });

  test('a lock saved by the store during the check shows the lock message, not "tries left"', async () => {
    const store = fakeStore({ pin: '1234' });
    store.checkPin = jest.fn(async () => {
      store.data.lock = { failedAttempts: 0, lockedUntil: START + 5 * 60000 };
      return false;
    });
    const { type, texts } = await render(store);
    await type('9999');
    expect(texts().some((t) => t.includes('Too many tries'))).toBe(true);
    expect(texts().some((t) => t.includes('attempts left'))).toBe(false);
    expect(store.data.lock.lockedUntil).toBe(START + 5 * 60000);
  });

  test('an offline error shows a friendly message and the keypad works again', async () => {
    const store = fakeStore({ pin: '1234' });
    store.checkPin = jest.fn().mockRejectedValueOnce(new Error('Network Error'));
    const { type, texts } = await render(store);
    await type('9999');
    expect(texts()).toContain('⚠ Could not check the PIN. Check the internet and try again.');
    await type('1234');
    expect(store.checkPin).toHaveBeenCalledTimes(2);
  });

  test('a storage failure on open still shows the PIN gate', async () => {
    const store = fakeStore({ pin: '1234' });
    store.loadLockState = jest.fn(async () => { throw new Error('storage'); });
    const { texts } = await render(store);
    expect(texts()).toContain('Enter Parent PIN');
  });
});
