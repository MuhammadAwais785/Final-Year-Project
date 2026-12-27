import React from 'react';
import { AccessibilityInfo, Image, StyleSheet, Text, useWindowDimensions } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Meadow } from '../src/components/ChildPage';
import GameTile from '../src/components/GameTile';
import StoryPicture from '../src/components/StoryPicture';
import ChildHomeScreen from '../src/modules/m03_games/ChildHomeScreen';
import PromptCard from '../src/modules/m03_games/PromptCard';
import { OBJECT_NAMING } from '../src/modules/m03_games/objectNamingContent';
import { SOUND_IMITATION } from '../src/modules/m03_games/soundContent';
import { SOUNDS } from '../src/modules/m07_intervention/calmingBreakText';
import SoundTile from '../src/modules/m07_intervention/SoundTile';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ default: jest.fn() }));
jest.mock('../src/context/ChildProfileContext', () => ({
  useChildProfile: () => ({ child: { name: 'علی', language: 'ur' } }),
}));

let tree;
async function render(element) {
  await act(async () => { tree = ReactTestRenderer.create(element); });
  return tree.root;
}
beforeEach(() => {
  useWindowDimensions.mockReturnValue({ width: 360, height: 800, fontScale: 1 });
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
});
afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = null;
  jest.restoreAllMocks();
});

test('meadow artwork fills the backdrop without capturing taps or hiding the content', async () => {
  const root = await render(<Meadow><Text>Play</Text></Meadow>);
  const image = root.findByType(Image);
  expect(image.props).toMatchObject({ pointerEvents: 'none', accessible: false, resizeMode: 'cover' });
  expect(StyleSheet.flatten(image.props.style)).toMatchObject({ position: 'absolute', width: '100%', height: '100%' });
  expect(root.findByType(Text).props.children).toBe('Play');
});

test.each(['en', 'ur'])('every %s object and sound has a local picture with the right spoken label', async (language) => {
  const items = [...OBJECT_NAMING.items, ...SOUND_IMITATION.items];
  const root = await render(<>{items.map((item) => <PromptCard key={item.id} item={item} language={language} />)}</>);
  const pics = root.findAllByType(StoryPicture);
  expect(pics).toHaveLength(items.length);
  const regions = pics.map((pic, i) => {
    const image = pic.findByType(Image);
    expect(image.props.source).toBeTruthy();
    expect(pic.findByProps({ accessibilityRole: 'image' }).props.accessibilityLabel).toBe(items[i][language].word);
    const { width, height, left, top } = StyleSheet.flatten(image.props.style);
    return [image.props.source.testUri, width, height, left, top].join('/');
  });
  expect(new Set(regions.slice(0, OBJECT_NAMING.items.length)).size).toBe(OBJECT_NAMING.items.length);
  expect(new Set(regions.slice(OBJECT_NAMING.items.length, OBJECT_NAMING.items.length + 3)).size).toBe(3);
  expect(root.findAllByType(Text).map((node) => node.props.children)).toEqual(items.map((item) => item[language].word));
});

test.each([[360, 1, false], [320, 1.5, true]])('at %i dp the four illustrated choices follow Urdu and available space', async (width, fontScale, horizontal) => {
  useWindowDimensions.mockReturnValue({ width, height: 720, fontScale });
  const root = await render(<ChildHomeScreen />);
  const tiles = root.findAllByType(GameTile);
  expect(tiles).toHaveLength(4);
  for (const tile of tiles) {
    expect(tile.props).toMatchObject({ horizontal, language: 'ur' });
    expect(tile.findByType(StoryPicture).findByType(Image).props.source).toBeTruthy();
    expect(tile.findAllByType(Text).map((t) => t.props.children)).toEqual([tile.props.title]);
  }
});

test('each calming option has an illustration and a non-colour selection cue', async () => {
  const root = await render(<>{SOUNDS.map(({ id, icon, en }) =>
    <SoundTile key={id} title={en} icon={icon} selected={id === 'rain'} />)}</>);
  root.findAllByType(SoundTile).forEach((tile, i) => {
    expect(tile.findByType(StoryPicture).findByType(Image).props.source).toBeTruthy();
    expect(tile.findAllByType(Text).map((node) => node.props.children)).toEqual([SOUNDS[i].en]);
    expect(tile.findAllByProps({ name: 'check' })).toHaveLength(SOUNDS[i].id === 'rain' ? 1 : 0);
  });
});
