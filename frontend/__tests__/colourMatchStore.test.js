import AsyncStorage from '@react-native-async-storage/async-storage';
import { getColourMatches, recordColourChoice, removeColourMatches } from '../src/modules/m03_games/colourMatchStore';
import { computeDashboardStats } from '../src/modules/m09_dashboard/dashboardStats';

jest.mock('@react-native-async-storage/async-storage', () => {
  const data = new Map();
  return {
    getItem: async (key) => data.get(key),
    setItem: jest.fn(async (key, value) => data.set(key, value)),
    removeItem: async (key) => data.delete(key),
  };
});

test('first taps are serialized per child and deletion waits for pending writes', async () => {
  await Promise.all([
    recordColourChoice('a', 'red', 'red'), recordColourChoice('a', 'blue', 'green'),
    recordColourChoice('a', 'blue', 'green'), recordColourChoice('b', 'red', 'blue'),
  ]);
  expect(await getColourMatches('a')).toEqual({
    total: 3, firstTry: 1, confused: [{ target: 'blue', selected: 'green', count: 2 }],
  });
  await Promise.all([recordColourChoice('a', 'red', 'blue'), removeColourMatches('a')]);
  expect(await getColourMatches('a')).toBeNull();
  expect(await getColourMatches('b')).toMatchObject({ total: 1, firstTry: 0 });
});

test('a failed write does not block a later choice and unrecognised IDs cannot be saved', async () => {
  AsyncStorage.setItem.mockRejectedValueOnce(new Error('full'));
  await expect(recordColourChoice('c', 'blue', 'red')).rejects.toThrow('full');
  await expect(recordColourChoice('c', 'cat', 'blue')).rejects.toThrow('Invalid colour');
  await recordColourChoice('c', 'blue', 'blue');
  expect(await getColourMatches('c')).toMatchObject({ total: 1, firstTry: 1 });
});

test('the dashboard keeps taps separate and counts only one spoken difficulty per colour and round', () => {
  const now = Date.now();
  const colourMatches = { total: 4, firstTry: 3, confused: [] };
  const onlyTaps = computeDashboardStats({ now, colourMatches });
  expect(onlyTaps.weeklyCorrect).toBe(0);
  expect(onlyTaps.weeklySessionsCount).toBe(0);
  expect(onlyTaps.colours).toEqual({ matches: colourMatches, review: [] });
  const session = { activity: 'colour_matching', clientId: 'a', startedAt: now - 10000, endedAt: now,
    practiced: 2, correct: 1, stars: 2 };
  const miss = { sessionClientId: 'a', promptId: 'light_blue', status: 'incorrect' };
  const stats = computeDashboardStats({ now, colourMatches,
    sessions: [session, { ...session, clientId: 'b', partial: true }],
    attempts: [miss, miss, { ...miss, sessionClientId: 'b' }, { ...miss, status: 'no_response', promptId: 'green' }],
  });
  expect(stats.colours.review).toEqual([{ id: 'light_blue', count: 1 }]);
});
