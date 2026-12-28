import React, { useEffect } from 'react';
import { AccessibilityInfo, Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import HoldToExitButton from '../src/components/HoldToExitButton';
import SpeechBubble from '../src/components/SpeechBubble';
import StarCounter from '../src/components/StarCounter';
import Waveform from '../src/components/Waveform';
import { ChildProfileProvider, useChildProfile } from '../test-utils/childProfile';
import { createMockRecognizer } from '../test-utils/mockRecognizer';
import ObjectNamingScreen from '../src/modules/m03_games/ObjectNamingScreen';
import MilestoneBadge from '../src/modules/m03_games/MilestoneBadge';
import { objectItem } from '../src/modules/m03_games/objectNamingContent';
import DoctorPrompt from '../src/modules/m02_avatar/DoctorPrompt';
import * as headPose from '../src/modules/m05_vision_ai/headPoseSource';

// The screen imports the real reward store; the tests pass a fake one, so storage is only stubbed.
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
}));

const ELSE = "It's something else.";
const IDS = ['apple', 'ball']; // 2 words per round keeps the tests short
const { act } = ReactTestRenderer;

// Renders the screen only once the child is in context, so it never starts in the wrong language.
function WithChild({ child, children }) {
  const { child: current, setChild } = useChildProfile();
  useEffect(() => setChild(child), [child, setChild]);
  return current ? children : null;
}

let tree;
async function render(script, { language = 'en', age, childId, recognizer, ...props } = {}) {
  const rec = recognizer ?? createMockRecognizer({ script });
  await act(async () => {
    tree = ReactTestRenderer.create(
      <ChildProfileProvider>
        <WithChild child={{ _id: childId, name: 'Ali', language, age }}>
          <ObjectNamingScreen recognizer={rec} itemIds={IDS} roundSize={2} {...props} />
        </WithChild>
      </ChildProfileProvider>,
    );
  });
  return rec;
}

const root = () => tree.root;
const bubble = () => root().findByType(SpeechBubble).props.text;
const has = (testID) => root().findAllByProps({ testID }).length > 0;
const press = async (testID) => act(async () => root().findByProps({ testID }).props.onPress());
const wait = async (ms = 1500) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
const shownWord = (language = 'en') => {
  const words = IDS.map((id) => objectItem(id)[language].word);
  return root().findAllByType(Text).map((t) => t.props.children).find((c) => words.includes(c));
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});
afterEach(async () => {
  if (tree) await act(async () => tree.unmount());
  tree = null;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('answers (UC-11)', () => {
  test('taking a breathing break keeps the same prompt and ignores late recognition', async () => {
    const answers = [];
    const recognizer = {
      recognize: jest.fn(() => new Promise((resolve) => answers.push(resolve))),
      cancel: jest.fn(),
    };
    const voice = { speakLine: jest.fn(async () => {}), stopSpeaking: jest.fn(async () => {}) };
    const onDone = jest.fn();
    await render([], { childId: 'kid', recognizer, voice, onDone });
    const word = shownWord();
    await press('pause-game');
    expect(recognizer.cancel).toHaveBeenCalled();
    await act(async () => answers[0]({ status: 'recognized', score: 99, heard: word }));
    await press('breathing-break');
    await press('feel-better');
    await press('resume-game');
    expect(shownWord()).toBe(word);
    expect(recognizer.recognize).toHaveBeenCalledTimes(2);
    await press('pause-game');
    await press('change-game');
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  test('a wave stays silent during recording, then offers the same question with no miss', async () => {
    let sample;
    let finish;
    const unsubscribe = jest.fn();
    jest.spyOn(headPose, 'subscribeHeadPose').mockImplementation((id, handlers) => {
      sample = handlers.onSample;
      handlers.onStatus('on');
      return unsubscribe;
    });
    const voice = { speakLine: jest.fn(async () => {}), stopSpeaking: jest.fn(async () => {}) };
    const recognizer = {
      recognize: jest.fn(() => new Promise((resolve) => { finish = resolve; })),
      cancel: jest.fn(),
    };
    await render([], { childId: 'kid', recognizer, voice });
    const word = shownWord();
    voice.speakLine.mockClear();
    await act(async () => { for (let at = 0; at <= 2500; at += 250) sample(40, at); });
    expect(root().findByType(DoctorPrompt).props.gesture).toBe('attention');
    expect(voice.speakLine).not.toHaveBeenCalled();
    await wait(1400);
    expect(root().findByType(DoctorPrompt).props.gesture).toBe('point');
    await act(async () => finish({ status: 'no_response', score: 0, heard: null }));
    await act(async () => { for (let at = 2750; at <= 4500; at += 250) sample(40, at); });
    expect(voice.speakLine).toHaveBeenCalledTimes(1);
    expect(voice.speakLine).toHaveBeenCalledWith("Hey Ali! Let's play together!", 'en',
      expect.objectContaining({ personalized: true, soft: true }));
    await act(async () => { for (let at = 4750; at <= 5250; at += 250) sample(0, at); });
    expect(root().findByType(DoctorPrompt).props.gesture).toBe('nod');
    await act(async () => { for (let at = 5500; at <= 8000; at += 250) sample(-40, at); });
    expect(root().findByType(DoctorPrompt).props.gesture).toBe('attention');
    await wait(1400);
    expect(root().findByType(DoctorPrompt).props.gesture).toBe('point');
    expect(voice.speakLine).toHaveBeenCalledTimes(1);
    expect(recognizer.recognize).toHaveBeenCalledTimes(1);
    expect(shownWord()).toBe(word);
    expect(has('listen-button')).toBe(true);
    expect(has('attention-camera-status')).toBe(true);
    await press('attention-camera-off');
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    // A late native event and the old gesture timer must both be harmless.
    await act(async () => { for (let at = 8250; at <= 9000; at += 250) sample(0, at); });
    await wait(1500);
    expect(root().findByType(DoctorPrompt).props.gesture).not.toBe('nod');
    expect(voice.speakLine).toHaveBeenCalledTimes(1);
    expect(has('attention-camera-status')).toBe(true);
    expect(has('attention-camera-off')).toBe(false);
    expect(root().findAllByType(Text).some((t) => t.props.children === 'Camera off')).toBe(true);
    await press('listen-button');
    expect(recognizer.recognize).toHaveBeenCalledTimes(2);
  });

  test.each(['en', 'ur'])('shows both labels but scores only the %s profile language', async (language) => {
    const recognizer = createMockRecognizer({ script: [] });
    const spy = jest.spyOn(recognizer, 'recognize');
    await render([], { recognizer, language, age: 4, level: 2, itemIds: undefined, focusSkills: ['naming_animals'] });
    const id = root().findByProps({ testID: 'prompt-picture' }).props.name;
    const item = objectItem(id);
    expect(item).toMatchObject({ level: 2, minAge: 3, skill: 'naming_animals' });
    const labels = root().findAllByType(Text).map((node) => node.props.children);
    expect(labels).toEqual(expect.arrayContaining([item.en.word, item.ur.word]));
    expect(root().findByProps({ testID: 'prompt-translation' }).props.children)
      .toBe(language === 'ur' ? item.en.word : item.ur.word);
    await wait();
    const answers = language === 'ur' ? [...item.ur.accepted, ...item.ur.roman] : item.en.accepted;
    expect(spy.mock.calls[0][0]).toMatchObject({ language, acceptedAnswers: answers });
  });

  test('saved focus affects the first picture but never changes an explicit easy round', async () => {
    await render([], { itemIds: undefined, roundSize: 6, focusSkills: ['naming_animals'] });
    const picture = () => root().findByProps({ testID: 'prompt-picture' }).props.name;
    expect(['cat', 'dog', 'fish', 'duck', 'bird']).toContain(picture());
    await act(async () => tree.unmount());
    await render([], { itemIds: ['ball'], roundSize: 1, focusSkills: ['naming_animals'] });
    expect(picture()).toBe('ball');
  });

  test('starts by listening with the question and an indicator', async () => {
    await render([]);
    expect(bubble()).toBe('What is this?');
    expect(has('listening')).toBe(true);
    expect(root().findByType(HoldToExitButton)).toBeTruthy();
  });

  test('word games keep the normal pass score: no level is sent, even at level 3 (BR-16)', async () => {
    const recognizer = createMockRecognizer({ script: [] });
    const spy = jest.spyOn(recognizer, 'recognize');
    await render([], { recognizer, level: 3 });
    await wait();
    expect(spy).toHaveBeenCalled();
    expect(spy.mock.calls[0][0]).not.toHaveProperty('level');
  });

  test('a right answer shows praise and stars, then Next word moves on', async () => {
    await render(['recognized']);
    const first = shownWord();
    await wait();
    expect(bubble()).toBe('Great job, Ali!');
    expect(has('correct-tick')).toBe(true);
    expect(root().findByType(StarCounter).props.count).toBe(2);
    expect(root().findAllByType(Text).some((t) => t.props.children === '+2 Stars!')).toBe(true);
    await press('next');
    expect(shownWord()).not.toBe(first);
    expect(bubble()).toBe('What is this?');
    expect(has('listening')).toBe(true);
  });

  test('the first wrong word gets encouragement only, including on replay', async () => {
    const voice = { speakLine: jest.fn(async () => {}), stopSpeaking: jest.fn(async () => {}) };
    await render(['incorrect'], { voice });
    const word = shownWord();
    expect(root().findAllByType(Waveform).length).toBe(1); // waveform while listening
    await wait();
    expect(shownWord()).toBe(word);
    expect(bubble()).toBe("Ali, let's try again!");
    expect(root().findByType(SpeechBubble).props.tone).toBe('default');
    expect(root().findByType(DoctorPrompt).props.gesture).toBe('encourage');
    await act(async () => root().findByType(SpeechBubble).props.onReplay());
    expect(voice.speakLine.mock.calls.map(([line]) => line)).toEqual(['What is this?', bubble(), bubble()]);
    const previous = voice.speakLine.mock.calls[1][2];
    const replay = voice.speakLine.mock.calls[2][2];
    expect(previous.isActive()).toBe(false);
    expect(replay.isActive()).toBe(true);
    expect(has('listen-button')).toBe(true);
    expect(has('listening')).toBe(false);
    expect(root().findAllByType(Waveform).length).toBe(0);
    await press('listen-button');
    expect(replay.isActive()).toBe(false);
  });

  test('the hint uses the hint tone; a first silent miss does not', async () => {
    await render(['no_response', 'incorrect']);
    await wait();
    expect(root().findByType(SpeechBubble).props.tone).toBe('default');
    await press('listen-button');
    await wait();
    expect(root().findByType(SpeechBubble).props.tone).toBe('hint');
  });

  test('an unclear answer never says wrong', async () => {
    await render(['inconclusive']);
    await wait();
    expect(bubble()).toBe("I couldn't hear that well. Let's try once more!");
    expect(bubble().toLowerCase()).not.toMatch(/wrong|incorrect|fail/);
  });

  test('a silent answer is treated like a miss', async () => {
    await render(['no_response']);
    await wait();
    expect(bubble()).toBe("Ali, let's try again!");
  });

  test('a hint appears from the Doctor after 2 misses', async () => {
    await render(['incorrect', 'incorrect']);
    const word = shownWord();
    await wait();
    await press('listen-button');
    await wait();
    expect(bubble()).toBe(`${ELSE} ${objectItem(IDS.find((id) => objectItem(id).en.word === word)).en.clue}`);
  });

  test('a correct retry after one wrong word earns both stars without a hint', async () => {
    await render(['incorrect', 'recognized']);
    await wait();
    await press('listen-button');
    await wait();
    expect(has('next')).toBe(true);
    expect(root().findByType(StarCounter).props.count).toBe(2);
  });

  test('silence twice brings the plain clue: nothing else was said', async () => {
    await render(['no_response', 'no_response']);
    const word = shownWord();
    await wait();
    await press('listen-button');
    await wait();
    expect(bubble()).toBe(objectItem(IDS.find((id) => objectItem(id).en.word === word)).en.clue);
  });

  test('after all hints the Doctor models the word and moves on without stars', async () => {
    await render(['incorrect', 'incorrect', 'incorrect', 'incorrect', 'incorrect']);
    const word = shownWord();
    for (let i = 0; i < 4; i++) {
      await wait();
      await press('listen-button');
    }
    await wait();
    expect(bubble()).toBe(`Here it is. ${word}. Let's try another one!`);
    expect(has('correct-tick')).toBe(false);
    expect(root().findByType(StarCounter).props.count).toBe(0);
    await press('next');
    expect(bubble()).toBe('What is this?');
  });

  test('startStars is added to the stars earned', async () => {
    await render(['recognized'], { startStars: 12 });
    await wait();
    expect(root().findByType(StarCounter).props.count).toBe(14);
  });
});

describe('summary (UI-4)', () => {
  async function finishRound(script) {
    const rec = await render(script);
    for (let i = 0; i < 2; i++) {
      await wait();
      await press('next');
    }
    return rec;
  }

  test('when nothing was named the summary says tried, not 0 of N', async () => {
    await render(Array(10).fill('incorrect')); // 2 words x 5 tries each, both move on
    for (let word = 0; word < 2; word++) {
      for (let attempt = 0; attempt < 4; attempt++) {
        await wait();
        await press('listen-button');
      }
      await wait();
      await press('next');
    }
    expect(root().findAllByType(Text).some((t) => t.props.children === 'You tried 2 things!')).toBe(true);
    expect(root().findAllByType(Text).some((t) => t.props.children === 'You named 0 of 2 things!')).toBe(false);
  });

  test('Play again resets the round and keeps the 4 stars already earned', async () => {
    await finishRound(['recognized', 'recognized']);
    expect(root().findByType(StarCounter).props.count).toBe(4);
    expect(root().findAllByType(Text).some((t) => t.props.children === 'You named 2 of 2 things!')).toBe(true);
    await press('play-again');
    expect(has('listening')).toBe(true);
    expect(root().findByType(StarCounter).props.count).toBe(4);
  });

  test('a hinted answer gives 1 star and Done calls onDone', async () => {
    const onDone = jest.fn();
    await render(['incorrect', 'incorrect', 'recognized', 'recognized'], { onDone });
    await wait();
    await press('listen-button');
    await wait();
    await press('listen-button');
    await wait();
    await press('next');
    await wait();
    await press('next');
    expect(root().findByType(StarCounter).props.count).toBe(3);
    await press('done');
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});

describe('listening control', () => {
  test('a double tap on listen starts one listen only', async () => {
    const rec = await render(['incorrect']);
    await wait();
    const spy = jest.spyOn(rec, 'recognize');
    const button = root().findByProps({ testID: 'listen-button' });
    await act(async () => {
      button.props.onPress();
      button.props.onPress();
    });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(has('listening')).toBe(true);
    await wait();
  });

  test('tapping while listening does nothing', async () => {
    const rec = await render([]);
    const spy = jest.spyOn(rec, 'recognize');
    expect(has('listen-button')).toBe(false);
    await wait();
    expect(spy).not.toHaveBeenCalled();
  });

  test('unmounting cancels listening and leaves no timers', async () => {
    const rec = createMockRecognizer({ script: ['recognized'] });
    const cancel = jest.spyOn(rec, 'cancel');
    await render([], { recognizer: rec });
    const clear = jest.spyOn(global, 'clearTimeout');
    await act(async () => tree.unmount());
    tree = null;
    expect(cancel).toHaveBeenCalled();
    expect(clear).toHaveBeenCalled(); // the recogniser's listen timer is cleared
  });

  test('holding the exit button cancels listening and calls onExit', async () => {
    const onExit = jest.fn();
    const rec = createMockRecognizer();
    const cancel = jest.spyOn(rec, 'cancel');
    await render([], { recognizer: rec, onExit });
    await act(async () => root().findByType(HoldToExitButton).props.onExit());
    expect(cancel).toHaveBeenCalled();
    expect(onExit).toHaveBeenCalled();
  });
});

describe('flow rules (reviewer)', () => {
  test.each([['normal', 6000, 1], ['gentle', 8000, 0.9], ['slow', 10000, 0.8]])(
    'the %s plan coordinates Doctor playback and the next listen after silence', async (pace, listenMs, rate) => {
      const voice = { speakLine: jest.fn(async () => {}), stopSpeaking: jest.fn(async () => {}) };
      const recognizer = {
        recognize: jest.fn().mockResolvedValueOnce({ status: 'no_response', score: null })
          .mockImplementation(() => new Promise(() => {})),
        cancel: jest.fn(),
      };
      await render([], { itemIds: undefined, age: 5, levelPlan: { level: 1, pace }, recognizer, voice });
      const [question, , options] = voice.speakLine.mock.calls[0];
      expect(options.playbackRate ?? 1).toBe(rate);
      expect(recognizer.recognize.mock.calls[0][0]).toMatchObject({ listenMs, measureResponse: true });
      expect(recognizer.recognize).toHaveBeenCalledTimes(1);
      await press('listen-button');
      expect(voice.speakLine.mock.calls.filter(([line]) => line === question)).toHaveLength(2);
      expect(recognizer.recognize.mock.calls[1][0].listenMs).toBe(Math.max(8000, listenMs));
    },
  );

  test('after a miss it waits for a tap: no listen loop when the child stays silent', async () => {
    const rec = await render(['no_response', 'no_response']);
    await wait();
    const spy = jest.spyOn(rec, 'recognize');
    await wait(20000);
    expect(spy).not.toHaveBeenCalled();
    expect(has('listen-button')).toBe(true);
  });

  test('hint level climbs from a clue to the first letter to saying the word together', async () => {
    await render(['incorrect', 'incorrect', 'incorrect', 'incorrect']);
    const word = shownWord();
    const item = objectItem(IDS.find((id) => objectItem(id).en.word === word));
    await wait();
    await press('listen-button');
    await wait();
    expect(bubble()).toBe(`${ELSE} ${item.en.clue}`);
    expect(root().findByType(DoctorPrompt).props.gesture).toBe('point');
    await press('listen-button');
    await wait();
    expect(bubble()).toBe(`${ELSE} It starts with "${word[0]}".`);
    await press('listen-button');
    await wait();
    expect(bubble()).toBe(`${ELSE} Say it with me: ${word}`);
  });

  test('unclear answers never bring a hint and never cost stars', async () => {
    await render(['inconclusive', 'inconclusive', 'recognized']);
    await wait();
    await press('listen-button');
    await wait();
    expect(bubble()).toBe("I couldn't hear that well. Let's try once more!");
    await press('listen-button');
    await wait();
    expect(root().findByType(StarCounter).props.count).toBe(2);
  });

  test('stars are given once per word even if Next is double tapped', async () => {
    await render(['recognized', 'recognized']);
    await wait();
    const next = root().findByProps({ testID: 'next' });
    await act(async () => { next.props.onPress(); next.props.onPress(); });
    expect(root().findByType(StarCounter).props.count).toBe(2);
    expect(has('listening')).toBe(true);
    await wait();
    expect(root().findByType(StarCounter).props.count).toBe(4);
  });

  test('a result cancelled by exit is ignored (no feedback, no stars)', async () => {
    const onExit = jest.fn();
    await render(['recognized'], { onExit });
    await act(async () => root().findByType(HoldToExitButton).props.onExit());
    await wait();
    expect(bubble()).toBe('What is this?');
    expect(root().findByType(StarCounter).props.count).toBe(0);
  });

  test('Play again starts a fresh round with each word once', async () => {
    await render(['recognized', 'recognized', 'recognized', 'recognized']);
    for (let i = 0; i < 2; i++) { await wait(); await press('next'); }
    await press('play-again');
    const seen = [];
    for (let i = 0; i < 2; i++) {
      seen.push(shownWord());
      await wait();
      await press('next');
    }
    expect(new Set(seen).size).toBe(2);
    expect(root().findByType(StarCounter).props.count).toBe(8);
  });
});

describe('Urdu (BR-3)', () => {
  test('uses Urdu text, each script in its own Text, right to left', async () => {
    await render(['incorrect', 'incorrect'], { language: 'ur' });
    expect(bubble()).toBe('یہ کیا ہے؟');
    expect(root().findByType(HoldToExitButton).props.label).toBe('والدین: باہر نکلنے کے لیے دبا کر رکھیں');
    const word = shownWord('ur');
    expect(word).toBeTruthy();
    const texts = root().findAllByType(Text);
    // No Text mixes Urdu and Latin letters, and none nests another Text.
    texts.forEach((t) => {
      const s = typeof t.props.children === 'string' ? t.props.children : '';
      expect(/[؀-ۿ]/.test(s) && /[A-Za-z]/.test(s)).toBe(false);
      expect(typeof t.props.children === 'object' && !Array.isArray(t.props.children) ? t.props.children : null).toBeNull();
    });
    const urdu = texts.find((t) => t.props.children === word);
    expect([].concat(urdu.props.style).flat().some((s) => s && s.writingDirection === 'rtl')).toBe(true);
    await wait();
    expect(bubble()).toBe('Ali، آئیں دوبارہ کوشش کریں۔');
    expect(root().findByType(SpeechBubble).props.tone).toBe('default');
    await press('listen-button');
    await wait();
    const item = IDS.map(objectItem).find((i) => i.ur.word === word);
    expect(bubble()).toBe(`یہ کچھ اور ہے۔ ${item.ur.clue}`);
  });
});

describe('rewards (FR-6, FR-8, BR-19)', () => {
  const fakeRewards = (result = { totalStars: 4, todayStars: 4, milestoneReachedToday: false, milestoneJustReached: false }) =>
    ({ addStars: jest.fn(async () => result) });
  const finish = async (script, props) => {
    await render(script, props);
    for (let i = 0; i < 2; i++) {
      await wait();
      await press('next');
    }
  };

  test('credits each correct turn immediately and never credits the summary again', async () => {
    const rewards = fakeRewards();
    await render(['recognized', 'recognized'], { childId: 'kid-1', rewards, now: () => 123 });
    await wait();
    expect(has('reward-stars')).toBe(true);
    expect(rewards.addStars).toHaveBeenCalledTimes(1);
    expect(rewards.addStars).toHaveBeenCalledWith('kid-1', 2, 123, 'object_naming');
    await press('next');
    expect(has('reward-stars')).toBe(false);
    await wait();
    await press('next');
    expect(has('milestone-badge')).toBe(false);
    await wait(5000);
    expect(rewards.addStars).toHaveBeenCalledTimes(2);
  });

  test('retry and hints stay unawarded until a correct response earns one star', async () => {
    const rewards = fakeRewards();
    await render(['incorrect', 'incorrect', 'recognized'], { childId: 'kid-1', rewards });
    for (let i = 0; i < 2; i++) {
      await wait();
      expect(has('reward-stars')).toBe(false);
      expect(rewards.addStars).not.toHaveBeenCalled();
      await press('listen-button');
    }
    await wait();
    expect(has('reward-stars')).toBe(true);
    expect(rewards.addStars).toHaveBeenCalledWith('kid-1', 1, expect.any(Number), 'object_naming');
  });

  test('shows the daily badge when the milestone is just reached, and hides it on Play again', async () => {
    const rewards = fakeRewards({ totalStars: 10, todayStars: 10, milestoneReachedToday: true, milestoneJustReached: true });
    await finish(['recognized', 'recognized'], { childId: 'kid-1', rewards });
    expect(root().findAllByType(MilestoneBadge)).toHaveLength(1);
    await press('play-again');
    expect(root().findAllByType(MilestoneBadge)).toHaveLength(0);
  });

  test('a double tap on Done does not add stars again', async () => {
    const rewards = fakeRewards();
    const onDone = jest.fn();
    await finish(['recognized', 'recognized'], { childId: 'kid-1', rewards, onDone });
    await act(async () => {
      const done = root().findByProps({ testID: 'done' });
      done.props.onPress();
      done.props.onPress();
    });
    expect(rewards.addStars).toHaveBeenCalledTimes(2);
  });

  test('nothing is saved without a child id', async () => {
    const rewards = fakeRewards();
    await finish(['recognized', 'recognized'], { rewards });
    expect(rewards.addStars).not.toHaveBeenCalled();
  });

  test('a round with no stars saves nothing', async () => {
    const rewards = fakeRewards();
    await render(Array(10).fill('incorrect'), { childId: 'kid-1', rewards });
    for (let word = 0; word < 2; word++) {
      for (let attempt = 0; attempt < 4; attempt++) {
        await wait();
        await press('listen-button');
      }
      await wait();
      await press('next');
    }
    expect(has('done')).toBe(true);
    expect(rewards.addStars).not.toHaveBeenCalled();
  });

  test('Play again saves the next round too', async () => {
    const rewards = fakeRewards();
    await finish(['recognized', 'recognized', 'recognized', 'recognized'], { childId: 'kid-1', rewards });
    await press('play-again');
    for (let i = 0; i < 2; i++) {
      await wait();
      await press('next');
    }
    expect(rewards.addStars).toHaveBeenCalledTimes(4);
  });

  test('a late milestone from the last round does not show on the next round', async () => {
    let release;
    const addStars = jest.fn()
      .mockImplementationOnce(() => new Promise((resolve) => { release = resolve; }))
      .mockResolvedValue({ milestoneJustReached: false });
    const script = ['recognized', 'recognized', 'recognized', 'recognized'];
    await finish(script, { childId: 'kid-1', rewards: { addStars } });
    await press('play-again');
    await act(async () => release({ milestoneJustReached: true }));
    for (let i = 0; i < 2; i++) {
      await wait();
      await press('next');
    }
    expect(addStars).toHaveBeenCalledTimes(4);
    expect(root().findAllByType(MilestoneBadge)).toHaveLength(0);
  });

  test('a slow save finishing after unmount sets no state', async () => {
    let release;
    const rewards = { addStars: jest.fn().mockResolvedValueOnce({}).mockImplementation(() => new Promise((resolve) => { release = resolve; })) };
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    await finish(['recognized', 'recognized'], { childId: 'kid-1', rewards });
    await act(async () => tree.unmount());
    tree = null;
    await act(async () => release({ milestoneJustReached: true }));
    expect(error).not.toHaveBeenCalled();
  });

  test('a failing save does not break the summary', async () => {
    const rewards = { addStars: jest.fn(async () => { throw new Error('disk'); }) };
    await finish(['recognized', 'recognized'], { childId: 'kid-1', rewards });
    expect(has('done')).toBe(true);
  });
});
