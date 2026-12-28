import React from 'react';
import { Text } from 'react-native';
import { act, create } from 'react-test-renderer';
import NetInfo from '@react-native-community/netinfo';
import { ChildProfileContext } from '../src/context/ChildProfileContext';
import { useAuth } from '../src/context/AuthContext';
import ActionButton from '../src/components/ActionButton';
import ToggleSwitch from '../src/components/ToggleSwitch';
import { saveConsent } from '../src/modules/m01_onboarding/consentStore';
import SpeechCheckProvider from '../src/modules/m04_speech_ai/deviceCheck/SpeechCheckProvider';
import SpeechCheckCard from '../src/modules/m04_speech_ai/deviceCheck/SpeechCheckCard';
import { useSpeechCheck } from '../src/modules/m04_speech_ai/deviceCheck/SpeechCheckContext';
import { scoringPolicy } from '../src/modules/m04_speech_ai/speechPolicy';

jest.mock('../src/context/AuthContext', () => ({ useAuth: jest.fn() }));

let tree;
let check;
function Inspector() {
  check = useSpeechCheck();
  return null;
}

async function display({ id = 'one', owner = 'parent', language = 'en', portal = true } = {}) {
  useAuth.mockReturnValue({ guardian: owner ? { id: owner } : null });
  const screen = <ChildProfileContext.Provider value={{ child: { _id: id, language } }}>
    <SpeechCheckProvider>
      <Inspector />
      {portal && <SpeechCheckCard key={id + language} language={language} />}
    </SpeechCheckProvider>
  </ChildProfileContext.Provider>;
  await act(async () => {
    if (tree) tree.update(screen);
    else tree = create(screen);
  });
}

const button = (title) => tree.root.findAllByType(ActionButton).find((b) => b.props.title === title);
const press = (title) => act(async () => { button(title).props.onPress(); });
const copy = () => tree.root.findAllByType(Text).map((node) => React.Children.toArray(node.props.children).join('')).join(' ');

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(async () => {
  if (tree) await act(async () => tree.unmount());
  tree = null;
  jest.useRealTimers();
});

test('the portal requires consent, conceals the result until labelled and clears only on confirmation', async () => {
  await display();
  expect(NetInfo.addEventListener).not.toHaveBeenCalled();
  await press('Set up a speech check');
  const start = 'Start · Quiet room';
  expect(button(start).props.disabled).toBe(true);
  await act(async () => tree.root.findByType(ToggleSwitch).props.onValueChange(true));
  expect(button(start).props.disabled).toBe(false);
  await press(start);
  await display({ portal: false });
  const disconnect = NetInfo.addEventListener.mock.results[0].value;
  await act(async () => {
    const trial = check.begin(scoringPolicy());
    trial.answer({ promptId: 'apple', status: 'recognized', score: 100 });
  });
  await display();
  expect(disconnect).toHaveBeenCalledTimes(1);
  expect(copy()).toContain('apple');
  expect(copy()).not.toContain('Score · 100');
  expect(button('Show results').props.disabled).toBe(true);
  await press('Different');
  await press('Show results');
  expect(copy()).toContain('Score · 100');
  expect(copy()).toContain('0 / 1 / 0 / 0');
  await press('Clear results');
  expect(check.snapshot().phase).toBe('results');
  await press('Yes, clear results');
  expect(check.snapshot()).toEqual({ phase: 'idle' });
});

test.each([{ id: 'two' }, { language: 'ur' }, { owner: 'another' }, { owner: null }])(
  'a scope change discards the old check and late callback %j', async (newScope) => {
    await display({ portal: false });
    const previous = check;
    let trial;
    await act(async () => {
      previous.arm('noisy');
      trial = previous.begin(scoringPolicy());
    });
    await display(newScope);
    trial.answer({ promptId: 'apple', status: 'recognized', score: 100 });
    expect(previous.snapshot()).toEqual({ phase: 'idle' });
    expect(check).not.toBe(previous);
    if (newScope.language === 'ur') expect(button('آواز کی جانچ کی تیاری')).toBeDefined();
    if (newScope.owner === null) expect(check).toBeNull();
  },
);

test('revoking consent or reaching the time limit ends observation', async () => {
  await display();
  await act(async () => { check.arm('quiet'); });
  await act(async () => { await saveConsent('one', { audioLocalAllowed: false }); });
  expect(check.snapshot().phase).toBe('idle');
  await act(async () => { check.arm('noisy'); });
  await act(async () => { await jest.advanceTimersByTimeAsync(10 * 60 * 1000); });
  expect(check.snapshot()).toMatchObject({ phase: 'review', expired: true, rows: [] });
  expect(check.begin(scoringPolicy())).toBeNull();
});
