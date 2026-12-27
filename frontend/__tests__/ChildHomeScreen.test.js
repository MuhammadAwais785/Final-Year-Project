import React, { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import GameTile from '../src/components/GameTile';
import HoldToExitButton, { HOLD_MS } from '../src/components/HoldToExitButton';
import SpeechBubble from '../src/components/SpeechBubble';
import StoryPicture from '../src/components/StoryPicture';
import StarCounter from '../src/components/StarCounter';
import { ChildProfileProvider, useChildProfile } from '../test-utils/childProfile';
import LevelBadges from '../src/modules/m03_games/LevelBadges';
import ChildHomeScreen, { GAMES } from '../src/modules/m03_games/ChildHomeScreen';

const flat = (node) => StyleSheet.flatten(node.props.style);
const tileLabel = (root, id) => root.findAll((n) => n.props.testID === id && n.props.accessibilityLabel)[0].props.accessibilityLabel;

function SetChild({ child }) {
  const { setChild } = useChildProfile();
  useEffect(() => setChild(child), [child, setChild]);
  return null;
}

async function render(child, props = {}) {
  let tree;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(
      <ChildProfileProvider>
        <SetChild child={child} />
        <ChildHomeScreen {...props} />
      </ChildProfileProvider>,
    );
  });
  mounted = tree;
  return tree.root;
}

let mounted;
beforeEach(() => jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false));
afterEach(() => {
  ReactTestRenderer.act(() => mounted?.unmount());
  mounted = null;
  jest.restoreAllMocks();
});

describe('ChildHomeScreen (UI-06)', () => {
  test('greets the child by name, shows stars and the three games in English', async () => {
    const root = await render({ name: 'Ali', language: 'en' }, { stars: 12, now: () => new Date(2026, 11, 27, 9).getTime() });
    expect(root.findByType(SpeechBubble).props.text).toBe("Good morning, Ali! Let's play!");
    expect(root.findByType(StarCounter).props.count).toBe(12);
    expect(root.findAllByType(GameTile).map((t) => t.props.title)).toEqual(['What is this?', 'Colours', 'Copy the sound', 'Blow the balloon']);
    expect(root.findByType(HoldToExitButton).props.label).toBe('Grown-ups: hold to exit');
  });

  test("uses the child's language: Urdu text, right to left (BR-3)", async () => {
    const root = await render({ name: 'علی', language: 'ur' }, { now: () => new Date(2026, 11, 27, 12).getTime() });
    expect(root.findByType(SpeechBubble).props.text).toBe('دوپہر بخیر، علی! آئیں کھیلیں!');
    expect(root.findAllByType(GameTile).map((t) => t.props.title)).toEqual(['یہ کیا ہے؟', 'رنگ', 'آواز دہرائیں', 'غبارہ پھلائیں']);
    expect(root.findAllByType(GameTile).every((t) => t.props.language === 'ur')).toBe(true);
    expect(root.findByType(HoldToExitButton).props.label).toBe('والدین: باہر نکلنے کے لیے دبا کر رکھیں');
  });

  test('greets without a name when no child is selected yet', async () => {
    const root = await render(null, { now: () => new Date(2026, 11, 27, 19).getTime() });
    expect(root.findByType(SpeechBubble).props.text).toBe("Good evening! Let's play!");
  });

  test('tapping a game tile reports which game was chosen', async () => {
    const onSelectGame = jest.fn();
    const root = await render({ name: 'Ali', language: 'en' }, { onSelectGame });
    GAMES.forEach((game) => {
      ReactTestRenderer.act(() => root.findByProps({ testID: `game-${game.id}` }).props.onPress());
    });
    expect(onSelectGame.mock.calls).toEqual([['object_naming', 0], ['colour_matching', 0], ['sound_imitation', 0]]);
  });

  test('the collection opens from home and the map, returning to the same screen', async () => {
    const trophies = { goldStars: 1, dailyBadges: 0, today: 2, stickers: { rabbit: 1 },
      byActivity: { object_naming: { count: 1, stickers: { rabbit: 1 } } } };
    const root = await render({ name: 'Ali', language: 'en' }, { trophies });
    const press = (testID) => ReactTestRenderer.act(async () => { root.findByProps({ testID }).props.onPress(); });
    await press('open-trophy-room');
    expect(root.findByProps({ testID: 'sticker-rabbit' }).props.accessibilityLabel).toContain('Bunny × 1');
    await press('close-trophy-room');
    await press('open-star-map');
    expect(tileLabel(root, 'map-game-object_naming')).toContain('1 gold star');
    await press('map-trophy-room');
    await press('close-trophy-room');
    expect(root.findByProps({ testID: 'activity-map' })).toBeTruthy();
  });

  test('the map shows actual stars, keeps earlier stars separate and launches the current level', async () => {
    const onSelectGame = jest.fn();
    const levels = { colour_matching: { level: 2, unlocked: [1, 2] } };
    const root = await render({ name: 'Ali', language: 'en' }, {
      stars: 12, byActivity: { colour_matching: 3, sound_imitation: 1 }, levels, onSelectGame,
    });
    await ReactTestRenderer.act(async () => { root.findByProps({ testID: 'open-star-map' }).props.onPress(); });
    expect(tileLabel(root, 'map-game-colour_matching')).toBe('Colours, 3 stars, Level 2, Level 3, locked');
    expect(tileLabel(root, 'map-game-sound_imitation')).toContain('1 star');
    expect(tileLabel(root, 'map-game-blow_balloon')).toContain('0 stars');
    expect(root.findAllByType(Text).some((t) => t.props.children === 'Earlier stars included · 8')).toBe(true);
    await ReactTestRenderer.act(async () => { root.findByProps({ testID: 'map-game-colour_matching' }).props.onPress(); });
    expect(onSelectGame).toHaveBeenCalledWith('colour_matching', 12);
    await ReactTestRenderer.act(async () => { root.findByProps({ testID: 'close-star-map' }).props.onPress(); });
    expect(root.findAllByType(GameTile)).toHaveLength(4);
  });

  test('the map follows the profile language', async () => {
    const root = await render({ name: 'علی', language: 'ur' }, { stars: 1, byActivity: { object_naming: 1 } });
    await ReactTestRenderer.act(async () => { root.findByProps({ testID: 'open-star-map' }).props.onPress(); });
    expect(tileLabel(root, 'map-game-object_naming')).toBe('یہ کیا ہے؟، 1 ستارہ');
    expect(tileLabel(root, 'map-game-blow_balloon')).toBe('غبارہ پھلائیں، 0 ستارے');
  });

  test('an unreadable balance offers a retry instead of invented game totals', async () => {
    const onRefreshStars = jest.fn(async () => {});
    const root = await render({ name: 'Ali', language: 'en' }, { starsUnavailable: true, onRefreshStars });
    await ReactTestRenderer.act(async () => { root.findByProps({ testID: 'open-star-map' }).props.onPress(); });
    expect(root.findAllByProps({ testID: 'activity-map' })).toHaveLength(0);
    await ReactTestRenderer.act(async () => { await root.findByProps({ testID: 'retry-star-map' }).props.onPress(); });
    expect(onRefreshStars).toHaveBeenCalledTimes(1);
  });

  test('shows level pills only for games that have a level (FR-9)', async () => {
    const levels = { colour_matching: { level: 2, unlocked: [1, 2] } };
    const root = await render({ name: 'Ali', language: 'en' }, { levels });
    const badges = root.findAllByType(LevelBadges);
    expect(badges).toHaveLength(1);
    expect(badges[0].props).toMatchObject({ level: 2, unlocked: [1, 2], language: 'en', tone: 'peach' });
    expect(tileLabel(root, 'game-colour_matching')).toBe('Colours, Level 2');
    expect(tileLabel(root, 'game-object_naming')).toBe('What is this?');
  });

  test('level pills follow the child\'s Urdu language (BR-3)', async () => {
    const levels = { colour_matching: { level: 2, unlocked: [1, 2] } };
    const root = await render({ name: 'Ali', language: 'ur' }, { levels });
    const badges = root.findAllByType(LevelBadges);
    expect(badges).toHaveLength(1);
    expect(badges[0].props.language).toBe('ur');
    expect(tileLabel(root, 'game-colour_matching')).toBe('رنگ، لیول 2');
  });

  test('a level entry without a valid level adds neither pills nor a tile label', async () => {
    const levels = { object_naming: { level: 9, unlocked: [1] } };
    const root = await render({ name: 'Ali', language: 'en' }, { levels });
    expect(root.findAllByType(LevelBadges)).toHaveLength(0);
    expect(tileLabel(root, 'game-object_naming')).toBe('What is this?');
  });

  test('shows no level pills without levels', async () => {
    const root = await render({ name: 'Ali', language: 'en' });
    expect(root.findAllByType(LevelBadges)).toHaveLength(0);
  });

  test('has no bottom navigation: the hold button is the only way out', async () => {
    const root = await render({ name: 'Ali', language: 'en' });
    const buttons = root.findAll((n) => n.props.accessibilityRole === 'button' && typeof n.type === 'string');
    const labels = buttons.map((b) => b.props.accessibilityLabel);
    expect(labels.sort()).toEqual(['Blow the balloon', 'Colours', 'Copy the sound', 'Grown-ups: hold to exit', 'Hear it again', 'Star map, 0 stars', 'What is this?']);
  });
});

describe('HoldToExitButton (UC-22)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  function renderButton(onExit) {
    let tree;
    ReactTestRenderer.act(() => {
      tree = ReactTestRenderer.create(<HoldToExitButton label="Grown-ups: hold to exit" onExit={onExit} />);
    });
    return tree.root.findByProps({ accessibilityRole: 'button' });
  }

  test('exits only after holding for the full time', () => {
    const onExit = jest.fn();
    const button = renderButton(onExit);
    ReactTestRenderer.act(() => button.props.onPressIn());
    ReactTestRenderer.act(() => jest.advanceTimersByTime(HOLD_MS - 1));
    expect(onExit).not.toHaveBeenCalled();
    ReactTestRenderer.act(() => jest.advanceTimersByTime(1));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  test('a quick tap or letting go early does not exit', () => {
    const onExit = jest.fn();
    const button = renderButton(onExit);
    ReactTestRenderer.act(() => {
      button.props.onPressIn();
      jest.advanceTimersByTime(HOLD_MS / 2);
      button.props.onPressOut();
      jest.advanceTimersByTime(HOLD_MS);
    });
    expect(onExit).not.toHaveBeenCalled();
  });
});

describe('StarCounter', () => {
  test('shows one star and the number, with a spoken label', () => {
    let tree;
    ReactTestRenderer.act(() => {
      tree = ReactTestRenderer.create(<StarCounter count={14} />);
    });
    const texts = tree.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toEqual([14]);
    expect(tree.root.findByType(StoryPicture).props.name).toBe('star');
    expect(tree.root.findByProps({ accessible: true }).props.accessibilityLabel).toBe('14 stars');
    expect(flat(tree.root.findByType(Text)).fontFamily).toBe('PlusJakartaSans-ExtraBold');
  });
});
