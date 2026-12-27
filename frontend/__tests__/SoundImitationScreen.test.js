import React, { useEffect } from 'react';
import { AccessibilityInfo, Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import PromptCard from '../src/modules/m03_games/PromptCard';
import { soundHistory } from '../test-utils/levelHistory';
import { readLevel } from '../src/modules/m06_difficulty/nextDifficulty';
import SpeechBubble from '../src/components/SpeechBubble';
import StarCounter from '../src/components/StarCounter';
import { ChildProfileProvider, useChildProfile } from '../test-utils/childProfile';
import { createMockRecognizer } from '../src/modules/m03_games/mockRecognizer';
import SoundImitationScreen from '../src/modules/m03_games/SoundImitationScreen';
import SpeechGameScreen from '../src/modules/m03_games/SpeechGameScreen';
import { easyRoundFor } from '../src/modules/m03_games/easyRound';
import { soundItem, soundItemIds } from '../src/modules/m03_games/soundContent';

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = {};
  return {
    getItem: jest.fn(async (k) => (k in store ? store[k] : null)),
    setItem: jest.fn(async (k, v) => { store[k] = v; }),
    removeItem: jest.fn(async (k) => { delete store[k]; }),
  };
});

const IDS = ['aa', 'ee'];
const { act } = ReactTestRenderer;

function WithChild({ child, children }) {
  const { child: current, setChild } = useChildProfile();
  useEffect(() => setChild(child), [child, setChild]);
  return current ? children : null;
}

let tree;
async function render(script, { language = 'en', childId, age, mode = 'speech', ...props } = {}) {
  const recognizer = createMockRecognizer({ script });
  await act(async () => {
    tree = ReactTestRenderer.create(
      <ChildProfileProvider>
        <WithChild child={{ _id: childId, name: 'Ali', language, age }}>
          <SoundImitationScreen recognizer={recognizer} itemIds={IDS} roundSize={2} {...props} />
        </WithChild>
      </ChildProfileProvider>,
    );
  });
  if (mode && has('sound-speech')) await press(`sound-${mode}`);
}

const root = () => tree.root;
const bubble = () => root().findByType(SpeechBubble).props.text;
const has = (testID) => root().findAllByProps({ testID }).length > 0;
const press = async (testID) => act(async () => root().findByProps({ testID }).props.onPress());
const wait = async (ms = 1500) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
const texts = () => root().findAllByType(Text).map((t) => t.props.children);
const shown = (lang) => IDS.map(soundItem).find((i) => texts().includes(i[lang].word));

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

describe('sound imitation game (UC-13)', () => {
  test('shows the sound and asks to say it like the doctor', async () => {
    await render([]);
    expect(shown('en')).toBeTruthy();
    expect(bubble()).toBe('Say it like me!');
  });

  test('asks the recogniser to score each sound with its own level (BR-16)', async () => {
    const recognizer = createMockRecognizer({ script: [] });
    const spy = jest.spyOn(recognizer, 'recognize');
    await act(async () => {
      tree = ReactTestRenderer.create(
        <ChildProfileProvider>
          <WithChild child={{ _id: undefined, name: 'Ali', language: 'en' }}>
            <SoundImitationScreen recognizer={recognizer} itemIds={IDS} roundSize={2} />
          </WithChild>
        </ChildProfileProvider>,
      );
    });
    await wait();
    const asked = spy.mock.calls[0][0];
    const item = IDS.map(soundItem).find((i) => i.en.accepted.join() === asked.acceptedAnswers.join());
    expect(asked.level).toBe(item.level);
  });

  test.each([['ba-ba', 2], ['word_cat', 3]])('sends level %s -> %i from the item, not a fixed level 1 (BR-16)', async (id, expected) => {
    const recognizer = createMockRecognizer({ script: [] });
    const spy = jest.spyOn(recognizer, 'recognize');
    await act(async () => {
      tree = ReactTestRenderer.create(
        <ChildProfileProvider>
          <WithChild child={{ _id: undefined, name: 'Ali', language: 'en' }}>
            <SoundImitationScreen recognizer={recognizer} itemIds={[id]} roundSize={1} />
          </WithChild>
        </ChildProfileProvider>,
      );
    });
    await wait();
    expect(soundItem(id).level).toBe(expected);
    expect(spy.mock.calls[0][0].level).toBe(expected);
  });

  test('a right answer shows praise and stars, then Next sound moves on', async () => {
    await render(['recognized']);
    await wait();
    expect(bubble()).toBe('Great job, Ali!');
    expect(root().findByType(StarCounter).props.count).toBe(2);
    expect(root().findByProps({ testID: 'next' }).props.title).toBe('Next sound');
  });

  test('two misses bring the clue as a hint', async () => {
    await render(['incorrect', 'incorrect']);
    const item = shown('en');
    await wait();
    expect(bubble()).toBe("Ali, let's try again!");
    await press('listen-button');
    await wait();
    expect(bubble()).toBe(`Almost! ${item.en.clue}`);
  });

  test('summary uses sound wording, never things or colours', async () => {
    await render(['recognized', 'recognized']);
    for (let i = 0; i < 2; i++) {
      await wait();
      await press('next');
    }
    const t = texts();
    expect(t).toContain('You said 2 of 2 sounds!');
    expect(t.some((s) => typeof s === 'string' && /things|colours/.test(s))).toBe(false);
  });

  test('saves the session once with the sound_imitation activity', async () => {
    const sessions = { saveSession: jest.fn(async (id, s) => s) };
    await render(['recognized', 'recognized'], { childId: 'kid-1', sessions });
    for (let i = 0; i < 2; i++) {
      await wait();
      await press('next');
    }
    await wait(5000);
    expect(sessions.saveSession).toHaveBeenCalledTimes(1);
    expect(sessions.saveSession.mock.calls[0][1].activity).toBe('sound_imitation');
  });

  test('Urdu uses a right-to-left primary label, with a separate translation', async () => {
    await render(['incorrect'], { language: 'ur' });
    const item = shown('ur');
    const word = root().findAllByType(Text).find((t) => t.props.children === item.ur.word);
    expect([].concat(word.props.style).flat().some((s) => s && s.writingDirection === 'rtl')).toBe(true);
    expect(bubble()).toBe('میری طرح بولیں!');
    texts().forEach((s) => {
      if (typeof s === 'string') expect(/[؀-ۿ]/.test(s) && /[A-Za-z]/.test(s)).toBe(false);
    });
    expect(texts()).toContain(item.en.word);
    expect(texts()).not.toContain('Say it like me!');
  });

  test('English shows the Urdu equivalent on the same card', async () => {
    await render([]);
    expect(root().findByProps({ testID: 'prompt-translation' }).props.children).toBe(shown('en').ur.word);
  });

  test('nature waits for a choice, then plays the reference and uses free transcription', async () => {
    const voice = { speakLine: jest.fn(async () => {}), stopSpeaking: jest.fn(async () => {}) };
    const recognizer = createMockRecognizer();
    const recognize = jest.spyOn(recognizer, 'recognize');
    await render([], { itemIds: undefined, mode: null, language: 'ur', level: 2, voice, recognizer });
    expect(recognize).not.toHaveBeenCalled();
    await press('sound-nature');
    const item = soundItemIds(2, 'nature').map(soundItem).find((it) => texts().includes(it.ur.word));
    const [line, language, options] = voice.speakLine.mock.calls.at(-1);
    expect(line).toContain(item.ur.word);
    expect(language).toBe('ur');
    expect(options.reference.testUri).toContain(`nature/${item.icon}.wav`);
    expect(recognize.mock.calls[0][0].level).toBeUndefined();
    await press('slow-replay');
    expect(voice.speakLine.mock.calls.at(-1)[2]).toMatchObject({ reference: options.reference, slow: true });
    expect(recognize).toHaveBeenCalledTimes(2);
    await wait();
    expect(root().findByType(StarCounter).props.count).toBe(2);
    expect(has('slow-replay')).toBe(false);
  });

  test('a parent-selected round uses only that target, then returns to the modes', async () => {
    const target = soundItem('nature_cat_1');
    const soundFocus = { target, eligible: () => true, select: jest.fn() };
    const voice = { speakLine: jest.fn(async () => {}), stopSpeaking: jest.fn(async () => {}) };
    await render([], { itemIds: undefined, mode: 'focus', voice, soundFocus });
    expect(soundFocus.select).toHaveBeenCalledWith(null);
    expect(voice.speakLine.mock.calls.at(-1)[2].slow).toBe(true);
    for (let i = 0; i < 3; i++) {
      expect(texts()).toContain(target.en.word);
      await wait();
      await press('next');
    }
    await press('play-again');
    expect(has('sound-nature')).toBe(true);
  });

  test('Play again waits for one local save and starts the newly earned level', async () => {
    const child = { _id: 'c-1', age: 5 };
    const levelPlan = await readLevel(async () => soundHistory(['nature', 'nature', 'speech']), child, 'sound_imitation');
    let finish;
    const sessions = {
      saveSession: jest.fn(() => new Promise((resolve) => { finish = resolve; })),
      getPracticeHistory: jest.fn(async () => soundHistory()),
    };
    await render(Array(6).fill('recognized'), { itemIds: undefined, roundSize: 6, age: 5,
      childId: child._id, level: 1, levelPlan, sessions, rewards: { addStars: async () => ({}) } });
    for (let i = 0; i < 6; i++) {
      await wait();
      await press('next');
    }
    expect(root().findByProps({ testID: 'play-again' }).props.disabled).toBe(true);
    expect(sessions.getPracticeHistory).not.toHaveBeenCalled();
    await act(async () => finish({ childId: child._id }));
    expect(root().findByProps({ testID: 'level-result' }).props.children).toContain('Level 2');
    await press('play-again');
    expect(root().findByType(PromptCard).props.item.level).toBe(2);
    expect(sessions.saveSession).toHaveBeenCalledTimes(1);
    expect(sessions.saveSession).toHaveBeenCalledWith(child._id, expect.objectContaining({ level: 1, contentBand: 5 }));
  });

  test('uses the level prop to pick the set', async () => {
    await render([], { itemIds: undefined, level: 3, roundSize: 1 });
    expect(texts().some((s) => ['ball', 'cat', 'dog', 'fish', 'milk', 'sun'].includes(s))).toBe(true);
    expect(has('listening')).toBe(true);
  });

  test.each([0, 4, '2', null, Number.NaN])('an unknown level %p falls back to level 1 sounds', async (level) => {
    await render([], { itemIds: undefined, level, roundSize: 1 });
    const level1 = soundItemIds(1).map((id) => soundItem(id).en.word);
    expect(texts().some((s) => level1.includes(s))).toBe(true);
  });

  test('level 2 shows a syllable', async () => {
    await render([], { itemIds: undefined, level: 2, roundSize: 1 });
    const level2 = soundItemIds(2).map((id) => soundItem(id).en.word);
    expect(texts().some((s) => level2.includes(s))).toBe(true);
  });

  test('a 3-year-old is never asked for pa, a 4-year-old can be', async () => {
    const ids = (age) => {
      const { itemIds, content, level } = root().findByType(SpeechGameScreen).props;
      return itemIds ?? content.itemIds(level, age);
    };
    await render([], { itemIds: undefined, level: 1, age: 3 });
    expect(ids(3)).not.toContain('pa');
    await act(async () => tree.unmount());
    await render([], { ...easyRoundFor('sound_imitation'), age: 3 }); // the round after a calming break
    expect(ids()).toEqual(['aa', 'ee', 'oo', 'ma', 'ba']);
    await act(async () => tree.unmount());
    await render([], { itemIds: undefined, level: 1, age: 4 });
    expect(ids(4)).toContain('pa');
  });

  test('given itemIds win over the level', async () => {
    await render([], { itemIds: ['word_sun'], level: 1, roundSize: 1 });
    expect(texts()).toContain('sun');
  });
});
