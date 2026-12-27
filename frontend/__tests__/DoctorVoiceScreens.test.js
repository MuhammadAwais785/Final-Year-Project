import React, { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import SpeechBubble from '../src/components/SpeechBubble';
import { ChildProfileProvider, useChildProfile } from '../test-utils/childProfile';
import DoctorAvatar from '../src/modules/m02_avatar/DoctorAvatar';
import ChildHomeScreen from '../src/modules/m03_games/ChildHomeScreen';
import { BREAK_TEXT } from '../src/modules/m07_intervention/calmingBreakText';
import { BREATH_MS } from '../src/modules/m07_intervention/BreathingStep';
import CalmingBreakScreen from '../src/modules/m07_intervention/CalmingBreakScreen';

const { act } = ReactTestRenderer;

const makeVoice = () => ({
  speakLine: jest.fn(async () => {}),
  stopSpeaking: jest.fn(async () => {}),
  hasVoice: jest.fn(async () => true),
});

// Shows the screen only once the child is set, as in the app (Child Mode opens with a child chosen).
function WithChild({ child, children }) {
  const { child: current, setChild } = useChildProfile();
  useEffect(() => setChild(child), [child, setChild]);
  return current ? children : null;
}

let tree;
async function render(Screen, child, props) {
  await act(async () => {
    tree = ReactTestRenderer.create(
      <ChildProfileProvider>
        <WithChild child={child}><Screen {...props} /></WithChild>
      </ChildProfileProvider>,
    );
  });
  return tree.root;
}
const press = (root, testID) => act(async () => root.findByProps({ testID }).props.onPress());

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

describe('Doctor voice on child home (FR-5, SI-3)', () => {
  test('speaks the greeting once in the child language, and the text is still shown', async () => {
    const voice = makeVoice();
    const now = () => new Date(2026, 11, 27, 17).getTime();
    const root = await render(ChildHomeScreen, { name: 'علی', language: 'ur' }, { voice, now });
    expect(voice.speakLine).toHaveBeenCalledTimes(1);
    expect(voice.speakLine).toHaveBeenCalledWith('شام بخیر، علی! آئیں کھیلیں!', 'ur', expect.objectContaining({ personalized: true }));
    expect(root.findByType(SpeechBubble).props.text).toBe('شام بخیر، علی! آئیں کھیلیں!');
  });

  test('the speaker button replays the greeting, and unmount stops the voice', async () => {
    const voice = makeVoice();
    const root = await render(ChildHomeScreen, { name: 'Ali', language: 'en' }, { voice });
    await act(async () => root.findByType(SpeechBubble).props.onReplay());
    expect(voice.speakLine).toHaveBeenCalledTimes(2);
    await act(async () => tree.unmount());
    tree = null;
    expect(voice.stopSpeaking).toHaveBeenCalled();
  });

  test('the Doctor bounces only while speaking', async () => {
    let finish;
    const voice = makeVoice();
    voice.speakLine = jest.fn(() => new Promise((r) => { finish = r; }));
    const root = await render(ChildHomeScreen, { name: 'Ali', language: 'en' }, { voice });
    expect(root.findByType(DoctorAvatar).props.speaking).toBe(true);
    await act(async () => finish());
    expect(root.findByType(DoctorAvatar).props.speaking).toBe(false);
  });
});

describe('Doctor voice in the calming break (FR-5, BR-30)', () => {
  test('each step line is spoken once', async () => {
    const voice = makeVoice();
    const root = await render(CalmingBreakScreen, { name: 'Ali', language: 'en' }, { voice });
    expect(voice.speakLine).toHaveBeenCalledTimes(1);
    expect(voice.speakLine.mock.calls[0][0]).toBe(BREAK_TEXT.en.start);
    await press(root, 'lets-breathe');
    const lines = voice.speakLine.mock.calls.map((c) => c[0]);
    expect(lines).toEqual([BREAK_TEXT.en.start, BREAK_TEXT.en.breatheIn]);
  });

  test('breathing cues are spoken softly, once per breath, in the child language', async () => {
    const voice = makeVoice();
    const root = await render(CalmingBreakScreen, { name: 'علی', language: 'ur' }, { voice, initialStep: 'breathing' });
    await act(async () => { jest.advanceTimersByTime(BREATH_MS); });
    const calls = voice.speakLine.mock.calls;
    expect(calls.map((c) => c[0])).toEqual([BREAK_TEXT.ur.breatheIn, BREAK_TEXT.ur.breatheOut]);
    expect(calls.every((c) => c[1] === 'ur' && c[2].soft === true)).toBe(true);
    expect(root.findByType(DoctorAvatar)).toBeTruthy();
  });

  test('leaving the break stops the voice', async () => {
    const voice = makeVoice();
    await render(CalmingBreakScreen, { name: 'Ali', language: 'en' }, { voice, initialStep: 'ready' });
    voice.stopSpeaking.mockClear();
    await act(async () => tree.unmount());
    tree = null;
    expect(voice.stopSpeaking).toHaveBeenCalled();
  });
});
