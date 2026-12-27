import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { getRewards } from '../src/modules/m03_games/rewardStore';
import { getPlayRewards } from '../src/modules/m03_games/playRewardStore';
import useChildGames from '../src/modules/m03_games/useChildGames';

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (callback) => require('react').useEffect(callback, [callback]),
}));
jest.mock('../src/modules/m03_games/rewardStore', () => ({ getRewards: jest.fn() }));
jest.mock('../src/modules/m03_games/playRewardStore', () => ({ getPlayRewards: jest.fn() }));

let tree;
let games;
function Home({ id }) {
  games = useChildGames({ _id: id, language: 'en', age: 4 });
  return null;
}

beforeEach(() => {
  getRewards.mockResolvedValue({ totalStars: 5 });
  getPlayRewards.mockResolvedValue([]);
});
afterEach(async () => {
  await act(async () => tree?.unmount());
  jest.resetAllMocks();
});

test('late results from a different child cannot replace the current home screen', async () => {
  let finish;
  getRewards.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
  await act(async () => { tree = ReactTestRenderer.create(<Home id="a" />); });
  expect(games.snapshot).toBeNull();
  await act(async () => tree.update(<Home id="b" />));
  expect(games.snapshot).toMatchObject({ childId: 'b', rewards: { totalStars: 5 } });
  await act(async () => finish({ totalStars: 99 }));
  expect(games.snapshot).toMatchObject({ childId: 'b', rewards: { totalStars: 5 } });
});

test('a failed reward read can be retried and an older refresh cannot undo the newer balance', async () => {
  getPlayRewards.mockRejectedValueOnce(new Error('unavailable'));
  await act(async () => { tree = ReactTestRenderer.create(<Home id="a" />); });
  expect(games.snapshot.trophies).toBeNull();
  let finish;
  getRewards.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
  const delayed = games.refresh();
  getRewards.mockResolvedValueOnce({ totalStars: 9 });
  await act(async () => games.refresh());
  await act(async () => { finish({ totalStars: 6 }); await delayed; });
  expect(games.snapshot).toMatchObject({ trophies: { goldStars: 0 }, rewards: { totalStars: 9 } });
});
