import React, { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import SpeechBubble from '../src/components/SpeechBubble';
import { ChildProfileProvider, useChildProfile } from '../test-utils/childProfile';
import DoctorAvatar from '../src/modules/m02_avatar/DoctorAvatar';
import { createDoctorVoice } from '../src/modules/m02_avatar/doctorVoice';
import { createMockRecognizer } from '../src/modules/m03_games/mockRecognizer';
import HoldToExitButton from '../src/components/HoldToExitButton';
import { objectItemIds } from '../src/modules/m03_games/objectNamingContent';
import SoundImitationScreen from '../src/modules/m03_games/SoundImitationScreen';
import ObjectNamingScreen from '../src/modules/m03_games/ObjectNamingScreen';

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

// Logs the order of speech and listening so a test can prove the mic never hears the Doctor (FR-5, FR-11).
function setup() {
  const log = [];
  const voice = {
    speakLine: jest.fn(async (text) => { log.push(`speak:${text}`); }),
    stopSpeaking: jest.fn(async () => { log.push('stop'); }),
  };
  const recognizer = createMockRecognizer({ script: [] });
  const recognize = recognizer.recognize;
  recognizer.recognize = (args) => { log.push('listen'); return recognize(args); };
  return { log, voice, recognizer };
}

function WithChild({ child, children }) {
  const { child: current, setChild } = useChildProfile();
  useEffect(() => setChild(child), [child, setChild]);
  return current ? children : null;
}

let tree;
async function render({ Screen = SoundImitationScreen, language = 'en', ...props }) {
  await act(async () => {
    tree = ReactTestRenderer.create(
      <ChildProfileProvider>
        <WithChild child={{ name: 'Ali', language }}>
          <Screen itemIds={Screen === ObjectNamingScreen ? objectItemIds().slice(0, 2) : IDS} roundSize={2} {...props} />
        </WithChild>
      </ChildProfileProvider>,
    );
  });
}
const root = () => tree.root;
const press = async (testID) => act(async () => root().findByProps({ testID }).props.onPress());
const wait = async (ms = 1500) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
const bubble = () => root().findByType(SpeechBubble);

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

describe('speech game voice (FR-5, SI-3)', () => {
  test('the prompt (with the sound) is spoken, then the mic is silenced, then it listens', async () => {
    const { log, voice, recognizer } = setup();
    await render({ voice, recognizer });
    expect(log[0]).toMatch(/^speak:Say it like me! \S+/); // includes the sound to copy
    expect(log.slice(0, 3)).toEqual([log[0], 'stop', 'listen']);
  });

  test('object naming speaks the question, and Urdu speaks in Urdu', async () => {
    const { log, voice, recognizer } = setup();
    await render({ Screen: ObjectNamingScreen, voice, recognizer, language: 'ur' });
    expect(voice.speakLine).toHaveBeenCalledWith('یہ کیا ہے؟', 'ur', expect.objectContaining({ owner: expect.any(Object) }));
    expect(log.indexOf('listen')).toBeGreaterThan(0);
  });

  test('stopSpeaking comes right before every listen, including after a retry', async () => {
    const { log, voice } = setup();
    const recognizer = createMockRecognizer({ script: ['inconclusive'] });
    const recognize = recognizer.recognize;
    recognizer.recognize = (args) => { log.push('listen'); return recognize(args); };
    await render({ voice, recognizer });
    await wait(); // first listen ends unclear -> retry
    await press('listen-button'); // the child taps the mic again
    await wait();
    const listens = log.map((e, i) => (e === 'listen' ? i : -1)).filter((i) => i >= 0);
    expect(listens).toHaveLength(2);
    listens.forEach((i) => expect(log[i - 1]).toBe('stop'));
  });

  test('feedback is spoken as it appears, and the avatar follows the voice', async () => {
    const { voice, recognizer } = setup();
    await render({ voice, recognizer });
    await wait();
    expect(bubble().props.text).toBe('Great job, Ali!');
    const lines = voice.speakLine.mock.calls.map((c) => c[0]);
    expect(lines).toContain('Great job, Ali!');
    expect(voice.speakLine).toHaveBeenLastCalledWith(bubble().props.text, 'en', expect.objectContaining({ personalized: true }));
    expect(root().findByType(DoctorAvatar).props.speaking).toBe(false); // fake voice has finished
  });

  test('the speaker button replays the current line', async () => {
    const { voice, recognizer } = setup();
    await render({ voice, recognizer });
    await wait();
    voice.speakLine.mockClear();
    await act(async () => bubble().props.onReplay());
    expect(voice.speakLine).toHaveBeenCalledTimes(1);
    expect(voice.speakLine.mock.calls[0][0]).toBe(bubble().props.text);
  });

  test('replay while listening says the prompt again before listening again', async () => {
    const { log, voice, recognizer } = setup();
    await render({ voice, recognizer });
    log.length = 0;
    await act(async () => bubble().props.onReplay());
    const speakAt = log.findIndex((e) => e.startsWith('speak:Say it like me!'));
    const listenAt = log.indexOf('listen');
    expect(speakAt).toBeGreaterThanOrEqual(0);
    expect(listenAt).toBeGreaterThan(speakAt);
  });

  test('speech stops on hold-to-exit, on Play again and on unmount', async () => {
    const { voice, recognizer } = setup();
    const onExit = jest.fn();
    await render({ voice, recognizer, onExit });
    await wait();
    await press('next');
    await wait();
    await press('next');
    await wait();
    voice.stopSpeaking.mockClear();
    await press('play-again');
    expect(voice.stopSpeaking).toHaveBeenCalled();
    voice.stopSpeaking.mockClear();
    await act(async () => root().findByType(HoldToExitButton).props.onExit());
    expect(voice.stopSpeaking).toHaveBeenCalled();
    expect(onExit).toHaveBeenCalled();
    voice.stopSpeaking.mockClear();
    await act(async () => tree.unmount());
    tree = null;
    expect(voice.stopSpeaking).toHaveBeenCalled();
  });

  test('with no voice available the game plays text-only and nothing breaks', async () => {
    const speech = {
      getAvailableVoices: jest.fn(async () => []),
      speak: jest.fn(async () => 'x'),
      stop: jest.fn(async () => {}),
      onFinish: jest.fn(), onStopped: jest.fn(), onError: jest.fn(),
    };
    const voice = createDoctorVoice(speech);
    const recognizer = createMockRecognizer({ script: ['recognized'] });
    await render({ voice, recognizer, language: 'ur' });
    await wait();
    expect(speech.speak).not.toHaveBeenCalled();
    expect(bubble().props.text).toBeTruthy();
    expect(root().findByProps({ testID: 'next' })).toBeTruthy(); // a right answer was still scored
  });

  test('a double tap on the mic listens once (guard kept)', async () => {
    const { voice } = setup();
    const recognizer = createMockRecognizer({ script: ['inconclusive'] });
    await render({ voice, recognizer });
    await wait(); // unclear -> retry
    const spy = jest.spyOn(recognizer, 'recognize');
    await act(async () => {
      const tap = root().findByProps({ testID: 'listen-button' }).props.onPress;
      tap();
      tap();
    });
    await wait(10);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
