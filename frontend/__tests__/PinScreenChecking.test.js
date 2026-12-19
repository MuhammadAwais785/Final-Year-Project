import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import PinScreen from '../src/modules/m01_onboarding/PinScreen';
import { PIN_TEXT } from '../src/modules/m01_onboarding/pinText';

// The "Checking…" state while the PIN hash runs (UC-23, BR-34).
const mounted = [];
afterEach(() => ReactTestRenderer.act(() => mounted.splice(0).forEach((t) => t.unmount())));

function deferredStore() {
  let release;
  const gate = new Promise((r) => { release = r; });
  return {
    release: (v) => release(v),
    hasPin: jest.fn(async () => true),
    savePin: jest.fn(async () => {}),
    checkPin: jest.fn(() => gate),
    loadLockState: jest.fn(async () => null),
    saveLockState: jest.fn(async () => {}),
  };
}

async function render(store, props = {}) {
  let tree;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<PinScreen store={store} now={() => 1_000_000} {...props} />);
  });
  mounted.push(tree);
  const press = (d) => ReactTestRenderer.act(async () => tree.root.findByProps({ testID: `pin-key-${d}` }).props.onPress());
  const texts = () => tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
  return { tree, press, texts };
}

describe('PinScreen checking state', () => {
  test('shows Checking while the PIN is checked, ignores extra taps, then clears it', async () => {
    const store = deferredStore();
    const onUnlocked = jest.fn();
    const { press, texts } = await render(store, { onUnlocked });
    for (const d of '1234') await press(d);
    expect(texts()).toContain(PIN_TEXT.en.checking);
    await press('5'); await press('6');
    expect(store.checkPin).toHaveBeenCalledTimes(1);
    await ReactTestRenderer.act(async () => { store.release(true); });
    expect(onUnlocked).toHaveBeenCalledTimes(1);
    expect(texts()).not.toContain(PIN_TEXT.en.checking);
  });

  test('a wrong PIN shows the warning only after checking ends', async () => {
    const store = deferredStore();
    const { press, texts } = await render(store);
    for (const d of '1234') await press(d);
    expect(texts().some((t) => t.startsWith('⚠'))).toBe(false);
    await ReactTestRenderer.act(async () => { store.release(false); });
    expect(texts()).not.toContain(PIN_TEXT.en.checking);
    expect(texts().some((t) => t.startsWith('⚠'))).toBe(true);
    expect(store.saveLockState).toHaveBeenCalledWith(expect.objectContaining({ failedAttempts: 1 }));
  });

  test('Urdu checking text is its own Text in Urdu only', async () => {
    const store = deferredStore();
    const { press, texts } = await render(store, { language: 'ur' });
    for (const d of '1234') await press(d);
    expect(texts()).toContain(PIN_TEXT.ur.checking);
    expect(texts()).not.toContain(PIN_TEXT.en.checking);
    await ReactTestRenderer.act(async () => { store.release(false); });
  });

  test('unmounting while checking does not throw or unlock', async () => {
    const store = deferredStore();
    const onUnlocked = jest.fn();
    const { tree, press } = await render(store, { onUnlocked });
    for (const d of '1234') await press(d);
    await ReactTestRenderer.act(async () => { tree.unmount(); });
    mounted.splice(0);
    const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
    await ReactTestRenderer.act(async () => { store.release(false); });
    await ReactTestRenderer.act(async () => new Promise((r) => setTimeout(r, 0)));
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    expect(onUnlocked).not.toHaveBeenCalled();
  });
});
