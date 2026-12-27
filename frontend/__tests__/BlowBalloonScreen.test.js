/* global Buffer */
import React, { useEffect } from 'react';
import { AccessibilityInfo, Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import HoldToExitButton from '../src/components/HoldToExitButton';
import SpeechBubble from '../src/components/SpeechBubble';
import { ChildProfileProvider, useChildProfile } from '../test-utils/childProfile';
import BlowBalloonScreen from '../src/modules/m03_games/BlowBalloonScreen';
import StarCounter from '../src/components/StarCounter';
import ChildHomeScreen from '../src/modules/m03_games/ChildHomeScreen';
import { getPlayRewards } from '../src/modules/m03_games/playRewardStore';
import { completionSticker } from '../../backend/src/shared/trophyPolicy';
import { BLOW } from '../src/utils/constants';

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = {};
  return {
    getItem: jest.fn(async (k) => store[k] ?? null),
    setItem: jest.fn(async (k, v) => { store[k] = v; }),
    removeItem: jest.fn(async (k) => { delete store[k]; }),
  };
});

const { act } = ReactTestRenderer;
const chunk = (amp, samples = 2048) => Buffer.from(new Int16Array(samples).fill(Math.round(amp * 32768)).buffer).toString('base64');

let tree;
let stream;
let rewards;
let clock;
let voice;
const LOUD = chunk(0.3);
const QUIET = chunk(0.005);

function WithChild({ child, children }) {
  const { child: current, setChild } = useChildProfile();
  useEffect(() => setChild(child), [child, setChild]);
  return current ? children : null;
}

async function mount(element, language = 'en') {
  await act(async () => {
    tree = ReactTestRenderer.create(
      <ChildProfileProvider><WithChild child={{ _id: 'k1', name: 'Ali', language }}>{element}</WithChild></ChildProfileProvider>,
    );
  });
  await act(async () => { await jest.advanceTimersByTimeAsync(10); });
}
const props = (extra = {}) => ({ audioStream: stream, rewards, voice, now: () => clock, requestMic: async () => 'granted', ...extra });
const root = () => tree.root;
const host = (id) => root().findAll((n) => n.props.testID === id && typeof n.type === 'string');
const tap = (id) => act(async () => root().findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function')[0].props.onPress());
const texts = () => root().findAllByType(Text).map((t) => [t.props.children].flat().join(''));
// One 128 ms chunk of mic input.
const feed = async (data, n = 1) => {
  for (let i = 0; i < n; i++) {
    clock += 128;
    await act(async () => { stream.handler(data); });
  }
};
const scaleOf = () => host('balloon')[0].props.style.find((s) => s && s.transform).transform[0].scale;
const chunksToFill = Math.ceil(BLOW.FILL_MS / 128) + 1;

beforeEach(() => {
  jest.useFakeTimers();
  clock = 1000;
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  stream = { handler: null, start: jest.fn(async (h) => { stream.handler = h; }), stop: jest.fn() };
  rewards = { addStars: jest.fn(async () => ({ milestoneJustReached: false })) };
  voice = { speakLine: jest.fn(async () => {}), stopSpeaking: jest.fn(async () => {}) };
});
afterEach(async () => {
  if (tree) await act(async () => tree.unmount());
  tree = null;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('BlowBalloonScreen', () => {
  test('the Doctor asks first (English), then the mic opens', async () => {
    await mount(<BlowBalloonScreen {...props()} />);
    expect(root().findByType(SpeechBubble).props.text).toBe('Take a big breath and blow!');
    expect(voice.speakLine).toHaveBeenCalledWith('Take a big breath and blow!', 'en', expect.objectContaining({ owner: expect.any(Object) }));
    expect(stream.start).toHaveBeenCalledTimes(1);
    expect(voice.stopSpeaking.mock.invocationCallOrder[0]).toBeLessThan(stream.start.mock.invocationCallOrder[0]);
  });

  test('Urdu text and right to left', async () => {
    await mount(<BlowBalloonScreen {...props()} />, 'ur');
    expect(root().findByType(SpeechBubble).props.text).toBe('گہری سانس لیں اور پھونکیں!');
    expect(host('attention-camera-status')).toHaveLength(1);
    expect(texts()).toContain('غبارہ 3 میں سے 1');
  });

  test('replay while blowing stops the mic before the Doctor speaks, then reopens it', async () => {
    await mount(<BlowBalloonScreen {...props()} />);
    expect(stream.start).toHaveBeenCalledTimes(1);
    stream.stop.mockClear();
    voice.speakLine.mockClear();
    await act(async () => root().findByType(SpeechBubble).props.onReplay());
    expect(stream.stop).toHaveBeenCalled();
    expect(voice.speakLine).toHaveBeenCalledWith('Take a big breath and blow!', 'en', expect.objectContaining({ owner: expect.any(Object) }));
    expect(stream.stop.mock.invocationCallOrder[0]).toBeLessThan(voice.speakLine.mock.invocationCallOrder[0]);
    await act(async () => { await jest.advanceTimersByTimeAsync(10); });
    expect(stream.start).toHaveBeenCalledTimes(2);
    expect(root().findByType(SpeechBubble).props.text).toBe('Take a big breath and blow!');
  });

  test('the Doctor sums up the round by voice once the last balloon pops', async () => {
    await mount(<BlowBalloonScreen {...props()} />);
    expect(voice.speakLine).not.toHaveBeenCalledWith('Great job, Ali! You popped 3 balloons!', 'en', expect.objectContaining({ personalized: true }));
    for (let b = 0; b < BLOW.ROUND_BALLOONS; b++) {
      await feed(LOUD, chunksToFill);
      await act(async () => { await jest.advanceTimersByTimeAsync(BLOW.POP_MS + 10); });
    }
    expect(voice.speakLine).toHaveBeenCalledWith('Great job, Ali! You popped 3 balloons!', 'en', expect.objectContaining({ personalized: true }));
  });

  test('the balloon grows while blowing and shrinks a little when the child stops', async () => {
    await mount(<BlowBalloonScreen {...props()} />);
    const start = scaleOf();
    await feed(LOUD, 5);
    const grown = scaleOf();
    expect(grown).toBeGreaterThan(start);
    await feed(QUIET, 2);
    expect(scaleOf()).toBeLessThan(grown);
    expect(scaleOf()).toBeGreaterThan(start);
  });

  test('quiet input never grows the balloon', async () => {
    await mount(<BlowBalloonScreen {...props()} />);
    const start = scaleOf();
    await feed(QUIET, 40);
    expect(scaleOf()).toBe(start);
    expect(rewards.addStars).not.toHaveBeenCalled();
  });

  test('a full balloon pops into stars once, then the next balloon starts', async () => {
    await mount(<BlowBalloonScreen {...props()} />);
    await feed(LOUD, chunksToFill);
    expect(host('pop')).toHaveLength(1);
    await feed(LOUD, 5); // more blowing while it pops changes nothing
    expect(rewards.addStars).toHaveBeenCalledTimes(1);
    expect(rewards.addStars).toHaveBeenCalledWith('k1', BLOW.STARS, expect.any(Number), 'blow_balloon');
    await act(async () => { await jest.advanceTimersByTimeAsync(BLOW.POP_MS + 10); });
    expect(host('balloon')).toHaveLength(1);
    expect(texts()).toContain('Balloon 2 of 3');
  });

  test('after the round: positive summary, mic off, Play again restarts, Done reports', async () => {
    const onDone = jest.fn();
    await mount(<BlowBalloonScreen {...props({ onDone })} />);
    for (let b = 0; b < BLOW.ROUND_BALLOONS; b++) {
      await feed(LOUD, chunksToFill);
      await act(async () => { await jest.advanceTimersByTimeAsync(BLOW.POP_MS + 10); });
    }
    expect(rewards.addStars).toHaveBeenCalledTimes(BLOW.ROUND_BALLOONS);
    expect(texts()).toContain('Great job, Ali! You popped 3 balloons!');
    expect(stream.stop).toHaveBeenCalled();
    await tap('done');
    expect(onDone).toHaveBeenCalledWith(BLOW.ROUND_BALLOONS * BLOW.STARS);
    await tap('play-again');
    await act(async () => { await jest.advanceTimersByTimeAsync(400); });
    expect(stream.start).toHaveBeenCalledTimes(2);
    expect(texts()).toContain('Balloon 1 of 3');
  });

  test('the mic stops on unmount and on exit', async () => {
    const onExit = jest.fn();
    await mount(<BlowBalloonScreen {...props({ onExit })} />);
    stream.stop.mockClear();
    await act(async () => root().findByType(HoldToExitButton).props.onExit());
    expect(stream.stop).toHaveBeenCalled();
    expect(onExit).toHaveBeenCalled();
    stream.stop.mockClear();
    await act(async () => tree.unmount());
    tree = null;
    expect(stream.stop).toHaveBeenCalled();
  });

  test('permission refused: a gentle message, the mic never opens, no crash', async () => {
    await mount(<BlowBalloonScreen {...props({ requestMic: async () => 'denied' })} />);
    expect(stream.start).not.toHaveBeenCalled();
    expect(root().findByType(SpeechBubble).props.text).toMatch(/grown-up/);
    expect(texts().join(' ')).not.toMatch(/wrong|error|fail/i);
  });

  test('a mic that fails to open shows the same gentle message', async () => {
    stream.start = jest.fn(async () => { throw new Error('busy'); });
    await mount(<BlowBalloonScreen {...props()} />);
    expect(host('retry')).toHaveLength(1);
  });

  test('leaving while the Doctor is still speaking never opens the mic', async () => {
    let finish;
    voice.speakLine = jest.fn(() => new Promise((r) => { finish = r; }));
    const onExit = jest.fn();
    await mount(<BlowBalloonScreen {...props({ onExit })} />);
    await act(async () => root().findByType(HoldToExitButton).props.onExit());
    await act(async () => { finish(); await jest.advanceTimersByTimeAsync(10); });
    expect(stream.start).not.toHaveBeenCalled();
    expect(onExit).toHaveBeenCalled();
  });

  test('a double tap on Play again opens the mic once', async () => {
    await mount(<BlowBalloonScreen {...props()} />);
    for (let b = 0; b < BLOW.ROUND_BALLOONS; b++) {
      await feed(LOUD, chunksToFill);
      await act(async () => { await jest.advanceTimersByTimeAsync(BLOW.POP_MS + 10); });
    }
    expect(host('completion-award')).toHaveLength(1);
    const again = root().findAll((n) => n.props.testID === 'play-again' && typeof n.props.onPress === 'function')[0].props.onPress;
    await act(async () => { again(); again(); });
    await act(async () => { await jest.advanceTimersByTimeAsync(10); });
    expect(stream.start).toHaveBeenCalledTimes(2); // the first round's open plus one for the new round
    expect(rewards.addStars).toHaveBeenCalledTimes(BLOW.ROUND_BALLOONS);
  });

  test('exit during the first pop and unmount save one partial receipt without gold', async () => {
    const onSessionSaved = jest.fn();
    const before = await getPlayRewards('k1');
    await mount(<BlowBalloonScreen {...props({ onSessionSaved })} />);
    await feed(LOUD, chunksToFill);
    await act(async () => root().findByType(HoldToExitButton).props.onExit());
    await act(async () => tree.unmount());
    tree = null;
    const added = (await getPlayRewards('k1')).slice(before.length);
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({ mode: 'blow_balloon', childId: 'k1', turns: 1, stars: 2, synced: false });
    expect(completionSticker(added[0])).toBeNull();
    expect(onSessionSaved).toHaveBeenCalledTimes(1);
  });

  test('nothing is saved as a session', async () => {
    await mount(<BlowBalloonScreen {...props()} />);
    await feed(LOUD, chunksToFill);
    const AsyncStorage = require('@react-native-async-storage/async-storage');
    expect(AsyncStorage.setItem.mock.calls.filter(([k]) => /session/i.test(k))).toHaveLength(0);
  });
});

describe('Blow the balloon tile on the Child Mode home', () => {
  test('opens the game full-screen and returns home on exit; other tiles still call onSelectGame', async () => {
    const onSelectGame = jest.fn();
    await mount(<ChildHomeScreen onSelectGame={onSelectGame} balloonProps={props()} />);
    await tap('game-colour_matching');
    expect(onSelectGame).toHaveBeenCalledWith('colour_matching', 0);
    await tap('game-blow_balloon');
    expect(onSelectGame).toHaveBeenCalledTimes(1);
    await act(async () => { await jest.advanceTimersByTimeAsync(10); });
    expect(root().findAllByType(BlowBalloonScreen)).toHaveLength(1);
    expect(host('game-colour_matching')).toHaveLength(0);
    await act(async () => root().findByType(HoldToExitButton).props.onExit());
    expect(root().findAllByType(BlowBalloonScreen)).toHaveLength(0);
    expect(host('game-blow_balloon')).toHaveLength(1);
  });

  test('opening the balloon stops the Doctor\'s home greeting', async () => {
    const now = () => new Date(2026, 11, 27, 8).getTime();
    await mount(<ChildHomeScreen balloonProps={props()} voice={voice} now={now} />);
    expect(voice.speakLine).toHaveBeenCalledWith("Good morning, Ali! Let's play!", 'en', expect.anything());
    const { isActive } = voice.speakLine.mock.calls[0][2];
    const before = voice.stopSpeaking.mock.calls.length;
    // Checked right at the tap, before the balloon's own (async) start can stop the voice.
    await act(async () => {
      root().findAll((n) => n.props.testID === 'game-blow_balloon' && typeof n.props.onPress === 'function')[0].props.onPress();
      expect(voice.stopSpeaking.mock.calls.length).toBeGreaterThan(before);
      expect(isActive()).toBe(false);
    });
    expect(root().findAllByType(BlowBalloonScreen)).toHaveLength(1);
  });

  test('stars from the balloon game show on the home counter after the child leaves', async () => {
    await mount(<ChildHomeScreen stars={12} voice={voice} balloonProps={props()} />);
    await tap('game-blow_balloon');
    await act(async () => { await jest.advanceTimersByTimeAsync(10); });
    await feed(LOUD, chunksToFill);
    expect(host('pop')).toHaveLength(1);
    await act(async () => root().findByType(HoldToExitButton).props.onExit());
    expect(root().findAllByType(BlowBalloonScreen)).toHaveLength(0);
    expect(root().findByType(StarCounter).props.count).toBe(12 + BLOW.STARS);
    await tap('open-star-map');
    const balloon = root().findByProps({ testID: 'map-game-blow_balloon' });
    expect(balloon.props.accessibilityLabel).toContain(`${BLOW.STARS} stars`);
  });
});
