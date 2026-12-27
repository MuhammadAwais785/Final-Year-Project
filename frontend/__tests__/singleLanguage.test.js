import React, { useEffect } from 'react';
import { AccessibilityInfo, Text, View } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { ChildProfileProvider, useChildProfile } from '../test-utils/childProfile';
import { LanguageProvider } from '../src/context/LanguageContext';
import BaselineScreen from '../src/modules/m01_onboarding/BaselineScreen';
import ChildProfileScreen from '../src/modules/m01_onboarding/ChildProfileScreen';
import ConsentScreen from '../src/modules/m01_onboarding/ConsentScreen';
import GoalsScreen from '../src/modules/m01_onboarding/GoalsScreen';
import HomeScreen from '../src/modules/m01_onboarding/HomeScreen';
import PinScreen from '../src/modules/m01_onboarding/PinScreen';
import ChildHomeScreen from '../src/modules/m03_games/ChildHomeScreen';
import { createMockRecognizer } from '../src/modules/m03_games/mockRecognizer';
import ObjectNamingScreen from '../src/modules/m03_games/ObjectNamingScreen';
import CalmingBreakScreen from '../src/modules/m07_intervention/CalmingBreakScreen';

// Controls follow one language. The language selectors and FR-7 picture
// translation are intentional exceptions.
jest.mock('../src/api/profiles', () => ({ createProfile: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () => {
  let data = {};
  return {
    getItem: jest.fn(async (k) => (k in data ? data[k] : null)),
    setItem: jest.fn(async (k, v) => { data[k] = v; }),
    removeItem: jest.fn(async (k) => { delete data[k]; }),
    clear: async () => { data = {}; },
  };
});
const AsyncStorage = require('@react-native-async-storage/async-storage');

const URDU = /[؀-ۿ]/;
const LATIN_WORD = /[A-Za-z]{2,}/;
let trees = [];

function SetChild({ child }) {
  const { setChild } = useChildProfile();
  useEffect(() => setChild(child), [child, setChild]);
  return null;
}

// The translation is a Text node itself, unlike the selector containers.
const EXEMPT_IDS = ['lang-en', 'lang-ur', 'option-en', 'option-ur'];
function screenTexts(root) {
  const exempt = new Set(EXEMPT_IDS.flatMap((id) => root.findAllByProps({ testID: id })).flatMap((n) => n.findAllByType(Text)));
  return root.findAllByType(Text)
    .filter((t) => !exempt.has(t) && t.props.testID !== 'prompt-translation')
    .map((t) => [].concat(t.props.children).flat().filter((c) => typeof c === 'string' || typeof c === 'number').join(''));
}

async function mount(element, child = { _id: 'kid', name: 'Ali', age: 5, language: 'en' }) {
  let tree;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<LanguageProvider><ChildProfileProvider><SetChild child={child} />{element}</ChildProfileProvider></LanguageProvider>);
  });
  trees.push(tree);
  return tree;
}

// A screen with no checked text would pass vacuously, so each check needs at least one text node.
const noUrdu = (root) => { expect(screenTexts(root).length).toBeGreaterThan(0); screenTexts(root).forEach((s) => expect(s).not.toMatch(URDU)); };
const noLatin = (root) => { expect(screenTexts(root).length).toBeGreaterThan(0); screenTexts(root).forEach((s) => expect(s).not.toMatch(LATIN_WORD)); };

const store = (hasPin = true) => ({
  hasPin: async () => hasPin,
  savePin: async () => {},
  checkPin: async () => false,
  loadLockState: async () => null,
  saveLockState: async () => {},
});
const CHECKLIST = { version: 't', tasks: [{ id: 'apple', icon: 'A', word: { en: 'apple', ur: 'سیب' } }] };

beforeEach(() => {
  AsyncStorage.clear();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});
afterEach(async () => {
  await ReactTestRenderer.act(async () => trees.forEach((t) => t.unmount()));
  trees = [];
  jest.restoreAllMocks();
});

describe('one language per screen: parent screens', () => {
  const screens = {
    Home: (language) => <HomeScreen language={language} childModeAvailable={false} />,
    'Pin (verify, with back and forgot)': (language) => <PinScreen store={store()} language={language} onBack={() => {}} onForgotPin={() => {}} />,
    'Pin (create)': (language) => <PinScreen store={store(false)} language={language} onBack={() => {}} />,
    Consent: (language) => <ConsentScreen language={language} />,
    Goals: (language) => <GoalsScreen language={language} />,
    'Child profile': (language) => <ChildProfileScreen language={language} onBack={() => {}} />,
  };

  Object.entries(screens).forEach(([name, make]) => {
    test(`${name} in English shows no Urdu`, async () => {
      noUrdu((await mount(make('en'))).root);
    });
    test(`${name} in Urdu shows no English words`, async () => {
      noLatin((await mount(make('ur'), { _id: 'kid', name: 'علی', age: 5, language: 'ur' })).root);
    });
  });

  test('Baseline in English shows no Urdu for an English child', async () => {
    noUrdu((await mount(<BaselineScreen language="en" checklist={CHECKLIST} />)).root);
  });
  test('Baseline in Urdu shows no English words for an Urdu child', async () => {
    noLatin((await mount(<BaselineScreen language="ur" checklist={CHECKLIST} />, { _id: 'kid', name: 'Ali', age: 5, language: 'ur' })).root);
  });
  test('Baseline answer shows the label then only the child-language word, each in its own Text', async () => {
    const en = (await mount(<BaselineScreen language="ur" checklist={CHECKLIST} />)).root;
    expect(screenTexts(en)).toEqual(expect.arrayContaining(['جواب:', 'apple']));
    expect(screenTexts(en)).not.toContain('سیب');
    const ur = (await mount(<BaselineScreen language="en" checklist={CHECKLIST} />, { _id: 'kid', name: 'Ali', age: 5, language: 'ur' })).root;
    expect(screenTexts(ur)).toEqual(expect.arrayContaining(['Answer:', 'سیب']));
    expect(screenTexts(ur)).not.toContain('apple');
  });
});

test('the helper still sees a mixed line in other option chips and pickers', async () => {
  const root = (await mount(<View accessibilityRole="radiogroup"><Text testID="option-5">Age عمر</Text></View>)).root;
  expect(screenTexts(root)).toContain('Age عمر');
});

describe('one language per screen: child screens follow the child language', () => {
  const urdu = { _id: 'kid', name: 'علی', age: 5, language: 'ur' };
  const english = { _id: 'kid', name: 'Ali', age: 5, language: 'en' };

  test('Child home', async () => {
    noUrdu((await mount(<ChildHomeScreen />, english)).root);
    noLatin((await mount(<ChildHomeScreen />, urdu)).root);
  });

  test('Calming break', async () => {
    noUrdu((await mount(<CalmingBreakScreen />, english)).root);
    noLatin((await mount(<CalmingBreakScreen />, urdu)).root);
  });

  test('Object naming translates only the picture label', async () => {
    const game = () => <ObjectNamingScreen recognizer={createMockRecognizer({ script: [] })} itemIds={['apple']} roundSize={1} />;
    const en = (await mount(game(), english)).root;
    const ur = (await mount(game(), urdu)).root;
    expect(en.findByProps({ testID: 'prompt-translation' }).props.children).toBe('سیب');
    expect(ur.findByProps({ testID: 'prompt-translation' }).props.children).toBe('apple');
    noUrdu(en);
    noLatin(ur);
  });
});
