import React from 'react';
import { StyleSheet, Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import ParentIcon from '../src/components/ParentIcon';
import StoryPicture from '../src/components/StoryPicture';
import GameTile, { TONES } from '../src/components/GameTile';
import { colors } from '../src/theme';
import LevelBadges from '../src/modules/m03_games/LevelBadges';
import { levelSummary } from '../src/modules/m03_games/levelBadgesText';

const flat = (node) => StyleSheet.flatten(node.props.style);
let tree;
afterEach(() => {
  ReactTestRenderer.act(() => tree?.unmount());
  tree = null;
});

async function render(element) {
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(element);
  });
  return tree.root;
}
const pill = (root, n) => root.findByProps({ testID: `level-${n}` });
const textsOf = (node) => node.findAllByType(Text).map((t) => t.props.children);

describe('LevelBadges (FR-9)', () => {
  test('current is filled, unlocked is light, locked is grey with a lock', async () => {
    const root = await render(<LevelBadges level={2} unlocked={[1, 2]} language="en" />);
    expect(flat(pill(root, 2)).backgroundColor).toBe(colors.onSky);
    expect(flat(pill(root, 1)).backgroundColor).toBe(colors.card);
    expect(flat(pill(root, 3)).backgroundColor).toBe(colors.exitBackground);
    expect(textsOf(pill(root, 3))).toEqual([3]);
    expect(pill(root, 3).findByType(ParentIcon).props.name).toBe('lock');
    expect(textsOf(pill(root, 1))).toEqual([1]);
    expect(textsOf(pill(root, 2))).toEqual([2]);
  });

  test('the filled current pill takes the tile tone', async () => {
    const root = await render(<LevelBadges level={2} unlocked={[1, 2]} tone="mint" />);
    expect(flat(pill(root, 2)).backgroundColor).toBe(TONES.mint.text);
    expect(flat(pill(root, 2)).backgroundColor).toBe(colors.onMint);
    expect(flat(pill(root, 1)).backgroundColor).toBe(colors.card);
  });

  test.each([['en', 'Level 3, locked', 'Level 2'], ['ur', 'لیول 3، بند', 'لیول 2']])(
    'only locked badges offer an explanation in %s', async (language, label, hint) => {
      const root = await render(<LevelBadges level={2} unlocked={[1, 2]} language={language} />);
      for (const n of [1, 2]) {
        expect(pill(root, n).props.importantForAccessibility).toBe('no-hide-descendants');
        expect(pill(root, n).props.accessibilityElementsHidden).toBe(true);
        expect(pill(root, n).props.onPress).toBeUndefined();
      }
      expect(pill(root, 3).props).toMatchObject({
        accessibilityRole: 'button', accessibilityLabel: label, accessibilityHint: expect.stringContaining(hint),
      });
      expect(pill(root, 3).parent.props.accessibilityElementsHidden).not.toBe(true);
    },
  );

  test('Urdu is laid out right to left', async () => {
    const root = await render(<LevelBadges level={2} unlocked={[1, 2]} language="ur" />);
    expect(flat(pill(root, 1).parent).flexDirection).toBe('row-reverse');
  });

  test('the current level is never shown locked, even if missing from unlocked', async () => {
    const root = await render(<LevelBadges level={3} unlocked={[1]} language="en" />);
    expect(flat(pill(root, 3)).backgroundColor).toBe(colors.onSky);
    expect(textsOf(pill(root, 3))).toEqual([3]);
    expect(textsOf(pill(root, 2))).toEqual([2]);
    expect(pill(root, 2).findByType(ParentIcon).props.name).toBe('lock');
    expect(flat(pill(root, 1)).backgroundColor).toBe(colors.card);
  });

  test('a locked badge explains the current level without triggering the game tile', async () => {
    const root = await render(<LevelBadges level={1} unlocked={[1]} />);
    const stopPropagation = jest.fn();
    await ReactTestRenderer.act(async () => pill(root, 2).props.onPress({ stopPropagation }));
    expect(stopPropagation).toHaveBeenCalledTimes(1);
    expect(root.findByProps({ testID: 'level-locked' }).props.children).toContain('Level 1');
    expect(pill(root, 1).props.onPress).toBeUndefined();
  });

  test('ignores bad input', async () => {
    let root = await render(<LevelBadges unlocked={[1]} />);
    expect(tree.toJSON()).toBeNull();
    ReactTestRenderer.act(() => tree.unmount());
    root = await render(<LevelBadges level={9} unlocked={[1]} />);
    expect(tree.toJSON()).toBeNull();
    ReactTestRenderer.act(() => tree.unmount());
    root = await render(<LevelBadges level={1} unlocked={[1, 7, 'x']} />);
    expect(root.findAll((n) => n.props.testID?.startsWith('level-') && typeof n.type === 'string')).toHaveLength(3);
    ReactTestRenderer.act(() => tree.unmount());
    root = await render(<LevelBadges level={1} unlocked="oops" />);
    expect(textsOf(pill(root, 2))).toEqual([2]);
    expect(pill(root, 2).findByType(ParentIcon).props.name).toBe('lock');
  });
});

describe('levelSummary', () => {
  test('names the level in the child\'s language', () => {
    expect(levelSummary(2, 'en')).toBe('Level 2');
    expect(levelSummary(2, 'ur')).toBe('لیول 2');
  });

  test('falls back to English for an unknown language', () => {
    expect(levelSummary(2, 'fr')).toBe('Level 2');
  });
});

describe('GameTile badge', () => {
  test('shows the badge under the title and keeps the title as its label', async () => {
    const root = await render(<GameTile title="Colours" icon="palette" testID="t" badge={<Text>BADGE</Text>} />);
    expect(root.findAll((n) => n.props.testID === 't' && n.props.accessibilityLabel)[0].props.accessibilityLabel).toBe('Colours');
    expect(textsOf(root)).toContain('BADGE');
  });

  test('adds the level to the tile label in English', async () => {
    const root = await render(<GameTile title="Colours" icon="palette" testID="t" badgeLabel="Level 2" badge={<Text>BADGE</Text>} />);
    expect(root.findAll((n) => n.props.testID === 't' && n.props.accessibilityLabel)[0].props.accessibilityLabel).toBe('Colours, Level 2');
  });

  test('adds the level to the tile label in Urdu', async () => {
    const root = await render(<GameTile title="رنگ" icon="palette" testID="t" language="ur" badgeLabel="لیول 2" />);
    expect(root.findAll((n) => n.props.testID === 't' && n.props.accessibilityLabel)[0].props.accessibilityLabel).toBe('رنگ، لیول 2');
  });

  test('shows artwork and a chevron with the title when there is no badge', async () => {
    const root = await render(<GameTile title="Colours" icon="palette" />);
    expect(textsOf(root)).toEqual(['Colours']);
    expect(root.findByType(StoryPicture).props.name).toBe('palette');
    expect(root.findByType(ParentIcon).props.name).toBe('chevron');
  });
});
