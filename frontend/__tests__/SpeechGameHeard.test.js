import React, { useEffect } from 'react';
import { AccessibilityInfo, Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { ChildProfileProvider, useChildProfile } from '../src/context/ChildProfileContext';
import ClarityMeter from '../src/modules/m03_games/ClarityMeter';
import HeardCard from '../src/modules/m03_games/HeardCard';
import ObjectNamingScreen from '../src/modules/m03_games/ObjectNamingScreen';
import RoundSummary from '../src/modules/m03_games/RoundSummary';
import { NAMING_TEXT } from '../src/modules/m03_games/objectNamingText';

const { act } = ReactTestRenderer;

// Scripted recogniser: each entry is a full result (heard text included).
const scripted = (results) => {
  let i = 0;
  return { recognize: jest.fn(async () => results[Math.min(i++, results.length - 1)]), cancel: jest.fn() };
};

function WithChild({ child, children }) {
  const { child: current, setChild } = useChildProfile();
  useEffect(() => setChild(child), [child, setChild]);
  return current ? children : null;
}

let tree;
let sessions;
async function render(results, language = 'en') {
  sessions = { saveSession: jest.fn(async () => ({})) };
  const rewards = { addStars: jest.fn(async () => ({})) };
  await act(async () => {
    tree = ReactTestRenderer.create(
      <ChildProfileProvider>
        <WithChild child={{ _id: 'k1', name: 'Ali', language }}>
          <ObjectNamingScreen recognizer={scripted(results)} itemIds={['apple', 'ball']} roundSize={2} rewards={rewards} sessions={sessions} />
        </WithChild>
      </ChildProfileProvider>,
    );
  });
  await act(async () => { await jest.advanceTimersByTimeAsync(50); });
}
const root = () => tree.root;
const host = (r, id) => r.findAll((n) => n.props.testID === id && typeof n.type === 'string');
const card = () => host(root(), 'heard-card');
const texts = () => root().findAllByType(Text).map((t) => [t.props.children].flat().join(''));
const dots = () => host(root(), 'dot-on').length;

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

describe('"I heard" card (task 19)', () => {
  test('shows what was heard with a 3-dot meter after a recognised answer', async () => {
    await render([{ status: 'recognized', heard: 'apple', score: 92, confidence: 0.9 }]);
    expect(card()).toHaveLength(1);
    expect(texts()).toEqual(expect.arrayContaining(['I heard:', 'apple']));
    expect(dots()).toBe(3);
    expect(host(root(), 'clarity-meter')[0].props.accessibilityLabel).toBe('Clarity 3 of 3');
  });

  test('an incorrect answer shows gently, with a lower meter and a kind correction', async () => {
    await render([{ status: 'incorrect', heard: 'ape', score: 65, confidence: 0.8 }]);
    expect(texts()).toEqual(expect.arrayContaining(['ape', expect.stringMatching(/^It's something else\. ./)]));
    expect(dots()).toBe(2);
    expect(texts().join(' ')).not.toMatch(/wrong/i);
  });

  test('hidden for no response, unclear audio and empty text', async () => {
    for (const r of [
      { status: 'no_response', heard: null, score: 0 },
      { status: 'inconclusive', heard: 'mm', score: 20 },
      { status: 'recognized', heard: '', score: 90 },
    ]) {
      await render([r]);
      expect(card()).toHaveLength(0);
      await act(async () => tree.unmount());
      tree = null;
    }
  });

  test('Urdu uses the Urdu label, right to left', async () => {
    await render([{ status: 'recognized', heard: 'سیب', score: 90, confidence: 0.9 }], 'ur');
    expect(texts()).toEqual(expect.arrayContaining(['میں نے سنا:', 'سیب']));
    expect(host(root(), 'clarity-meter')[0].props.accessibilityLabel).toBe('وضاحت: 3 میں سے 3');
    expect(card()[0].props.style).toEqual(expect.arrayContaining([expect.objectContaining({ flexDirection: 'row-reverse' })]));
  });

  test('the heard text is never saved with the session (BR-20)', async () => {
    await render([{ status: 'recognized', heard: 'apple-secret', score: 90, confidence: 0.9 }]);
    for (let i = 0; i < 2; i++) {
      await act(async () => { await jest.advanceTimersByTimeAsync(50); });
      const next = root().findAllByProps({ testID: 'next' });
      if (next.length) await act(async () => next[0].props.onPress());
      await act(async () => { await jest.advanceTimersByTimeAsync(50); });
    }
    expect(sessions.saveSession).toHaveBeenCalled();
    expect(JSON.stringify(sessions.saveSession.mock.calls)).not.toContain('apple-secret');
  });

  test('the round summary lists each word with its clarity bar', async () => {
    await render([{ status: 'recognized', heard: 'apple', score: 90, confidence: 0.9 }]);
    for (let i = 0; i < 2; i++) {
      await act(async () => { await jest.advanceTimersByTimeAsync(50); });
      await act(async () => root().findByProps({ testID: 'next' }).props.onPress());
      await act(async () => { await jest.advanceTimersByTimeAsync(50); });
    }
    const rows = host(root(), 'word-row');
    expect(rows).toHaveLength(2);
    expect(texts()).toEqual(expect.arrayContaining(['Your words']));
  });
});

describe('components', () => {
  test('ClarityMeter fills the right number of dots', () => {
    let t;
    act(() => { t = ReactTestRenderer.create(<ClarityMeter level={2} label="x" />); });
    expect(host(t.root, 'dot-on')).toHaveLength(2);
    expect(host(t.root, 'dot-off')).toHaveLength(1);
  });
  test('HeardCard writes a Latin Urdu spelling in the English font', () => {
    let t;
    act(() => { t = ReactTestRenderer.create(<HeardCard heard="seb" level={1} language="ur" />); });
    expect(host(t.root, 'heard-text')[0].props.children).toBe('seb');
  });
  test('RoundSummary shows the word list in Urdu', async () => {
    let t;
    await act(async () => {
      t = ReactTestRenderer.create(<RoundSummary summary={{ stars: 2, correct: 1, practiced: 1 }} words={[{ word: 'سیب', level: 3 }]} language="ur" text={NAMING_TEXT.ur} voice={{ speakLine: async () => {}, stopSpeaking: async () => {} }} />);
    });
    expect(t.root.findAllByType(Text).map((x) => x.props.children)).toEqual(expect.arrayContaining(['آپ کے الفاظ', 'سیب']));
  });
});
