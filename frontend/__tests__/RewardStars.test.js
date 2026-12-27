import React from 'react';
import { Animated } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import StoryPicture from '../src/components/StoryPicture';
import { RewardStars } from '../src/modules/m03_games/RewardStars';

const { act } = ReactTestRenderer;
let tree;
let start;
let stop;

beforeEach(() => {
  start = jest.fn();
  stop = jest.fn();
  jest.spyOn(Animated, 'timing').mockReturnValue({ start, stop });
});

afterEach(async () => {
  await act(async () => tree?.unmount());
  jest.restoreAllMocks();
});

test('starts one animation on mount and never starts again after a replay or backgrounding', async () => {
  const stars = (animate) => <RewardStars count={2} language="en" animate={animate} />;
  await act(async () => { tree = ReactTestRenderer.create(stars(true)); });
  expect(start).toHaveBeenCalledTimes(1);
  expect(tree.root.findAllByType(StoryPicture)).toHaveLength(2);
  await act(async () => { tree.update(stars(true)); });
  await act(async () => { tree.update(stars(false)); });
  expect(stop).toHaveBeenCalledTimes(1);
  await act(async () => { tree.update(stars(true)); });
  expect(start).toHaveBeenCalledTimes(1);
});

test('a hinted success with reduced motion has one still star and a spoken Urdu label', async () => {
  await act(async () => { tree = ReactTestRenderer.create(<RewardStars count={1} language="ur" animate={false} />); });
  expect(start).not.toHaveBeenCalled();
  expect(tree.root.findAllByType(StoryPicture)).toHaveLength(1);
  expect(tree.root.findByProps({ testID: 'reward-stars' }).props.accessibilityLabel).toBe('+1 ستارہ!');
});
