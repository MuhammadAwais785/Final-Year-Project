import React, { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import HoldToExitButton from '../src/components/HoldToExitButton';
import SpeechBubble from '../src/components/SpeechBubble';
import { ChildProfileProvider, useChildProfile } from '../src/context/ChildProfileContext';
import { createMockRecognizer } from '../src/modules/m03_games/mockRecognizer';
import SoundImitationScreen from '../src/modules/m03_games/SoundImitationScreen';

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = {};
  return {
    getItem: jest.fn(async (k) => (k in store ? store[k] : null)),
    setItem: jest.fn(async (k, v) => { store[k] = v; }),
    removeItem: jest.fn(async (k) => { delete store[k]; }),
  };
});

const { act } = ReactTestRenderer;
const IDS = ['aa', 'ee'];

// A realistic voice: a line keeps "speaking" until the test finishes it or stopSpeaking() is called.
function slowVoice(log) {
  const pending = [];
  const settleAll = () => pending.splice(0).forEach((p) => p.resolve());
  return {
    pending,
    finishCurrent: () => { const p = pending.shift(); log.push(`done:${p.text}`); p.resolve(); },
    speakLine: jest.fn((text) => new Promise((resolve) => {
      log.push(`speak:${text}`);
      pending.push({ text, resolve });
    })),
    stopSpeaking: jest.fn(async () => { log.push('stop'); settleAll(); }),
    hasVoice: jest.fn(async () => true),
  };
}

function setup(script = []) {
  const log = [];
  const voice = slowVoice(log);
  const recognizer = createMockRecognizer({ script });
  const recognize = recognizer.recognize;
  recognizer.recognize = jest.fn((args) => { log.push('listen'); return recognize(args); });
  return { log, voice, recognizer };
}

function WithChild({ child, children }) {
  const { child: current, setChild } = useChildProfile();
  useEffect(() => setChild(child), [child, setChild]);
  return current ? children : null;
}

let tree;
async function render(props) {
  await act(async () => {
    tree = ReactTestRenderer.create(
      <ChildProfileProvider>
        <WithChild child={{ _id: 'c1', name: 'Ali', language: 'en' }}>
          <SoundImitationScreen itemIds={IDS} roundSize={2} {...props} />
        </WithChild>
      </ChildProfileProvider>,
    );
  });
}
const root = () => tree.root;
const wait = async (ms = 1500) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
const bubble = () => root().findByType(SpeechBubble);
const listens = (log) => log.filter((e) => e === 'listen').length;

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});
afterEach(async () => {
  if (tree) await act(async () => tree.unmount());
  tree = null;
  jest.clearAllTimers();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('speech game voice with a slow voice (FR-5, mic never hears the Doctor)', () => {
  test('the mic stays closed while the prompt is still being spoken', async () => {
    const { log, voice, recognizer } = setup();
    await render({ voice, recognizer });
    await wait(5000);
    expect(listens(log)).toBe(0);
    await act(async () => voice.finishCurrent());
    expect(log.slice(-3)).toEqual([expect.stringMatching(/^done:Say it like me!/), 'stop', 'listen']);
  });

  test('unmount while the prompt is speaking never opens the mic', async () => {
    const { log, voice, recognizer } = setup();
    await render({ voice, recognizer });
    await act(async () => tree.unmount());
    tree = null;
    await act(async () => { voice.pending.forEach((p) => p.resolve()); });
    await wait();
    expect(listens(log)).toBe(0);
  });

  test('replay tapped twice during the prompt gives one listen, after the last line', async () => {
    const { log, voice, recognizer } = setup();
    await render({ voice, recognizer });
    await act(async () => { bubble().props.onReplay(); bubble().props.onReplay(); });
    await act(async () => { while (voice.pending.length) voice.finishCurrent(); });
    await wait(10);
    expect(listens(log)).toBe(1);
    const at = log.indexOf('listen');
    expect(log[at - 1]).toBe('stop');
    expect(voice.pending).toHaveLength(0); // nothing still speaking when the mic opened
  });

  test('a tap on the mic while the retry line is still spoken silences the Doctor before listening', async () => {
    const { log, voice, recognizer } = setup(['inconclusive']);
    await render({ voice, recognizer });
    await act(async () => voice.finishCurrent());
    await wait(); // unclear -> retry, the feedback line is now speaking
    expect(voice.pending.length).toBe(1);
    await act(async () => root().findByProps({ testID: 'listen-button' }).props.onPress());
    await wait(10);
    const at = log.lastIndexOf('listen');
    expect(listens(log)).toBe(2);
    expect(log[at - 1]).toBe('stop');
    expect(voice.pending.length).toBe(0);
  });

  test('hold-to-exit while the prompt is speaking does not open the mic afterwards', async () => {
    const { log, voice, recognizer } = setup();
    const onExit = jest.fn(); // the parent has not unmounted the screen yet
    await render({ voice, recognizer, onExit });
    await act(async () => root().findByType(HoldToExitButton).props.onExit());
    await wait();
    expect(onExit).toHaveBeenCalled();
    expect(listens(log)).toBe(0);
  });

  test('an answer heard after hold-to-exit does not save the round a second time', async () => {
    const { voice } = setup();
    const recognizer = createMockRecognizer({ script: ['recognized'] });
    const sessions = { saveSession: jest.fn(async () => ({})) };
    const rewards = { addStars: jest.fn(async () => ({})) };
    await render({ voice, recognizer, sessions, rewards, onExit: jest.fn() });
    await act(async () => voice.finishCurrent());
    await wait(); // first answer scored -> a session exists to save
    await act(async () => root().findByProps({ testID: 'next' }).props.onPress()); // second prompt now speaking
    await act(async () => root().findByType(HoldToExitButton).props.onExit());
    await wait();
    await act(async () => tree.unmount());
    tree = null;
    expect(sessions.saveSession).toHaveBeenCalledTimes(1);
  });
});
