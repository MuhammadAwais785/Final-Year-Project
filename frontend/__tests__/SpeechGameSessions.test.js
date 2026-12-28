import React, { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import HoldToExitButton from '../src/components/HoldToExitButton';
import { ChildProfileProvider, useChildProfile } from '../test-utils/childProfile';
import ColourMatchingScreen from '../src/modules/m03_games/ColourMatchingScreen';
import { createMockRecognizer } from '../test-utils/mockRecognizer';
import ObjectNamingScreen from '../src/modules/m03_games/ObjectNamingScreen';
import { SpeechCheckContext } from '../src/modules/m04_speech_ai/deviceCheck/SpeechCheckContext';
import { createSpeechCheck } from '../src/modules/m04_speech_ai/deviceCheck/speechCheck';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
}));

const { act } = ReactTestRenderer;

function WithChild({ child, children }) {
  const { child: current, setChild } = useChildProfile();
  useEffect(() => setChild(child), [child, setChild]);
  return current ? children : null;
}

let tree;
let clock;
let rewards;
async function render(script, {
  Screen = ObjectNamingScreen, ids = ['cat', 'dog'], language = 'en',
  recognizer = createMockRecognizer({ script }), check = null, ...props
} = {}) {
  rewards = { addStars: jest.fn(async () => ({ milestoneJustReached: false })) };
  await act(async () => {
    tree = ReactTestRenderer.create(
      <ChildProfileProvider>
        <WithChild child={{ _id: 'kid-1', name: 'Ali', language }}>
          <SpeechCheckContext.Provider value={check}>
            <Screen recognizer={recognizer} itemIds={ids} roundSize={2} rewards={rewards} now={() => (clock += 100)} {...props} />
          </SpeechCheckContext.Provider>
        </WithChild>
      </ChildProfileProvider>,
    );
  });
}
const root = () => tree.root;
const has = (testID) => root().findAllByProps({ testID }).length > 0;
const press = async (testID) => act(async () => root().findByProps({ testID }).props.onPress());
const wait = async (ms = 1500) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
const exitNow = async () => act(async () => root().findByType(HoldToExitButton).props.onExit());
const finishRound = async () => {
  for (let i = 0; i < 2; i++) {
    await wait();
    await press('next');
  }
  await wait(100);
};
const fake = () => ({ saveSession: jest.fn(async () => ({})) });

beforeEach(() => {
  clock = 1000;
  jest.useFakeTimers();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});
afterEach(async () => {
  if (tree) await act(async () => tree.unmount());
  tree = null;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('the optional device check observes game feedback without changing saved attempts', async () => {
  const check = createSpeechCheck({ clock: () => 3700 });
  check.arm('quiet');
  const sessions = fake();
  const recognize = jest.fn(async ({ onSpeechEnd }) => {
    onSpeechEnd(2400);
    return { status: 'recognized', score: 90, heard: 'private' };
  });
  await render([], { sessions, check, recognizer: { recognize, cancel: jest.fn() }, onExit: jest.fn() });
  await wait(50);
  await wait(50);
  await exitNow();
  expect(check.snapshot().phase).toBe('review');
  expect(check.snapshot().rows).toEqual([
    { promptId: expect.any(String), status: 'recognized', score: 90, delayMs: 1300 },
  ]);
  const [attempt] = sessions.saveSession.mock.calls[0][1].round.attemptLog;
  expect(attempt).not.toHaveProperty('delayMs');
  expect(attempt).not.toHaveProperty('heard');
});

describe('technical failures leave the prompt and progress intact', () => {
  const answer = { status: 'recognized', score: 90, heard: 'cat' };
  const failure = (error) => ({ status: 'inconclusive', error, score: null, heard: null });

  test('retrying twice repeats the same prompt once and earns only the real answer', async () => {
    const recognize = jest.fn().mockResolvedValueOnce(failure('microphone')).mockResolvedValue(answer);
    const sessions = fake();
    await render([], { sessions, recognizer: { recognize, cancel: jest.fn() }, onOpenParent: jest.fn() });
    await wait();
    expect(has('speech-recovery')).toBe(true);
    for (const id of ['listen-button', 'listening', 'next', 'helper-right', 'speech-parent']) expect(has(id)).toBe(false);
    expect(rewards.addStars).not.toHaveBeenCalled();
    const retry = root().findByProps({ testID: 'speech-retry' }).props.onPress;
    await act(async () => { retry(); retry(); });
    await wait();
    expect(recognize).toHaveBeenCalledTimes(2);
    expect(recognize.mock.calls[1][0].acceptedAnswers).toEqual(recognize.mock.calls[0][0].acceptedAnswers);
    expect(has('speech-recovery')).toBe(false);
    expect(has('next')).toBe(true);
    await exitNow();
    expect(rewards.addStars).toHaveBeenCalledTimes(1);
    expect(sessions.saveSession.mock.calls[0][1].round.attemptLog).toHaveLength(1);
  });

  test('Urdu permission guidance offers parent access and leaves an empty round unsaved', async () => {
    const onOpenParent = jest.fn();
    const sessions = fake();
    const recognize = jest.fn().mockResolvedValue(failure('phoneBlocked'));
    await render([], { sessions, language: 'ur', recognizer: { recognize, cancel: jest.fn() }, onOpenParent });
    await wait();
    expect(root().findByProps({ testID: 'speech-problem' }).props.children).toContain('مائیکروفون');
    await press('speech-parent');
    expect(onOpenParent).toHaveBeenCalledTimes(1);
    expect(sessions.saveSession).not.toHaveBeenCalled();
    expect(rewards.addStars).not.toHaveBeenCalled();
  });

  test('leaving after a rejected listen saves just the earlier answers', async () => {
    const recognize = jest.fn().mockResolvedValueOnce(answer).mockRejectedValueOnce(new Error('native detail'));
    const onDone = jest.fn();
    const sessions = fake();
    await render([], { sessions, recognizer: { recognize, cancel: jest.fn() }, onDone });
    await wait();
    await press('next');
    await wait();
    expect(root().findByProps({ testID: 'speech-problem' }).props.children).not.toContain('native detail');
    await press('speech-back');
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(sessions.saveSession).toHaveBeenCalledTimes(1);
    const saved = sessions.saveSession.mock.calls[0][1];
    expect(saved.partial).toBe(true);
    expect(saved.round.attemptLog).toHaveLength(1);
    expect(rewards.addStars).toHaveBeenCalledTimes(1);
  });
});

describe('speech game saves sessions (UC-5 POST-1)', () => {
  test('a finished round is saved once with activity, stars and attempts', async () => {
    const sessions = fake();
    await render(['recognized', 'recognized'], { sessions });
    await finishRound();
    await wait(3000);
    expect(sessions.saveSession).toHaveBeenCalledTimes(1);
    const [childId, saved] = sessions.saveSession.mock.calls[0];
    expect(childId).toBe('kid-1');
    expect(saved).toMatchObject({ activity: 'object_naming', partial: false });
    expect(saved.startedAt).toBeLessThan(saved.endedAt);
    expect(saved.round.attemptLog).toHaveLength(2);
    expect(saved.round.results.reduce((n, r) => n + r.stars, 0)).toBe(4);
  });

  test('Play again saves the next round as a new session with a new startedAt', async () => {
    const sessions = fake();
    await render(Array(4).fill('recognized'), { sessions });
    await finishRound();
    await press('play-again');
    await finishRound();
    await wait(3000);
    expect(sessions.saveSession).toHaveBeenCalledTimes(2);
    const [a, b] = sessions.saveSession.mock.calls.map((c) => c[1]);
    expect(b.startedAt).toBeGreaterThan(a.startedAt);
    expect(b.startedAt).toBeGreaterThanOrEqual(a.endedAt);
    expect(b.round).not.toBe(a.round);
  });

  test('exit mid-round saves a partial session', async () => {
    const sessions = fake();
    const onExit = jest.fn();
    await render(['recognized'], { sessions, onExit });
    await wait();
    await exitNow();
    expect(sessions.saveSession).toHaveBeenCalledTimes(1);
    expect(sessions.saveSession.mock.calls[0][1]).toMatchObject({ activity: 'object_naming', partial: true });
    expect(sessions.saveSession.mock.calls[0][1].round.attemptLog).toHaveLength(1);
    expect(onExit).toHaveBeenCalled();
  });

  test('exit with no attempts saves nothing', async () => {
    const sessions = fake();
    const onExit = jest.fn();
    await render([], { sessions, onExit });
    await exitNow();
    expect(sessions.saveSession).not.toHaveBeenCalled();
    expect(onExit).toHaveBeenCalled();
  });

  test('exit after finishing does not save twice', async () => {
    const sessions = fake();
    await render(['recognized', 'recognized'], { sessions });
    await finishRound();
    await exitNow();
    await wait(3000);
    expect(sessions.saveSession).toHaveBeenCalledTimes(1);
  });

  test('a failing store does not crash the screen', async () => {
    const sessions = { saveSession: jest.fn(async () => { throw new Error('disk full'); }) };
    const onExit = jest.fn();
    await render(['recognized', 'recognized'], { sessions, onExit });
    await finishRound();
    await wait(3000);
    expect(has('play-again')).toBe(true);
    await exitNow();
    expect(onExit).toHaveBeenCalled();
  });

  test('colour matching saves with its own activity id', async () => {
    const sessions = fake();
    await render(['recognized', 'recognized'], { Screen: ColourMatchingScreen, sessions, ids: ['red', 'blue'] });
    await finishRound();
    expect(sessions.saveSession.mock.calls[0][1].activity).toBe('colour_matching');
  });

  test('exit on the last correct screen before Next saves the session and its stars once (stores agree)', async () => {
    const sessions = fake();
    const onExit = jest.fn();
    await render(['recognized', 'recognized'], { sessions, onExit });
    await wait();
    await press('next');
    await wait(); // last prompt answered: correct screen, Next not pressed
    expect(has('next')).toBe(true);
    await exitNow();
    await exitNow(); // double hold
    await wait(3000);
    expect(sessions.saveSession).toHaveBeenCalledTimes(1);
    expect(sessions.saveSession.mock.calls[0][1].partial).toBe(false);
    expect(rewards.addStars.mock.calls.map(([, stars]) => stars)).toEqual([2, 2]);
  });

  test('a round with no prompts saves no empty session', async () => {
    const sessions = fake();
    await render([], { sessions, ids: [] });
    await wait(3000);
    expect(sessions.saveSession).not.toHaveBeenCalled();
  });

  test('leaving without the exit button (screen removed) still saves the partial round once', async () => {
    const sessions = fake();
    await render(['recognized'], { sessions });
    await wait();
    await act(async () => tree.unmount());
    tree = null;
    expect(sessions.saveSession).toHaveBeenCalledTimes(1);
    expect(sessions.saveSession.mock.calls[0][1].partial).toBe(true);
  });
  test('exit mid-round credits the stars already earned once (BR-28)', async () => {
    const sessions = fake();
    await render(['recognized'], { sessions, onExit: jest.fn() });
    await wait();
    await exitNow();
    await exitNow();
    expect(rewards.addStars).toHaveBeenCalledTimes(1);
    expect(rewards.addStars.mock.calls[0][1]).toBe(2);
    expect(sessions.saveSession.mock.calls[0][1].partial).toBe(true);
  });

  test('a screen removed for a calming break credits earned stars', async () => {
    const sessions = fake();
    await render(['recognized'], { sessions });
    await wait();
    await act(async () => tree.unmount());
    tree = null;
    expect(rewards.addStars).toHaveBeenCalledTimes(1);
    expect(rewards.addStars.mock.calls[0][1]).toBe(2);
  });

  test('without an explicit level the session is saved without a level field (easy round, BR-14)', async () => {
    const sessions = fake();
    await render(['recognized', 'recognized'], { sessions });
    await finishRound();
    expect(sessions.saveSession.mock.calls[0][1]).not.toHaveProperty('level');
  });
});
