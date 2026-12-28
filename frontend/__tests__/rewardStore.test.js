import * as store from '../src/modules/m03_games/rewardStore';
import { GAME } from '../src/utils/constants';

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

const { addStars, getRewards } = store;
const M = GAME.DAILY_MILESTONE_STARS;
const DAY1 = new Date(2026, 10, 20, 10).getTime();
const DAY2 = new Date(2026, 10, 21, 10).getTime();

beforeEach(() => AsyncStorage.clear());

describe('rewardStore', () => {
  test('starts at zero', async () => {
    expect(await getRewards('a', DAY1)).toEqual({ totalStars: 0, todayStars: 0, milestoneReachedToday: false, byActivity: {} });
  });

  test('adds to the total and today', async () => {
    await addStars('a', 2, DAY1);
    const r = await addStars('a', 3, DAY1);
    expect(r).toMatchObject({ totalStars: 5, todayStars: 5, milestoneJustReached: false });
    expect(await getRewards('a', DAY1)).toEqual({ totalStars: 5, todayStars: 5, milestoneReachedToday: false, byActivity: {} });
  });

  test('today resets on a new day but the total stays', async () => {
    await addStars('a', M, DAY1);
    expect(await getRewards('a', DAY2)).toEqual({ totalStars: M, todayStars: 0, milestoneReachedToday: false, byActivity: {} });
    const r = await addStars('a', 2, DAY2);
    expect(r).toMatchObject({ totalStars: M + 2, todayStars: 2 });
  });

  test('the milestone is reported exactly once', async () => {
    expect((await addStars('a', M - 1, DAY1)).milestoneJustReached).toBe(false);
    const cross = await addStars('a', 2, DAY1);
    expect(cross).toMatchObject({ milestoneJustReached: true, milestoneReachedToday: true });
    expect((await addStars('a', 2, DAY1)).milestoneJustReached).toBe(false);
    expect((await addStars('a', M, DAY2)).milestoneJustReached).toBe(true); // a new day earns it again
  });

  test.each([[-2], [NaN], [1.5], [0], ['3'], [undefined], [Infinity]])('ignores bad input %p', async (bad) => {
    await addStars('a', 2, DAY1);
    const r = await addStars('a', bad, DAY1);
    expect(r).toMatchObject({ totalStars: 2, todayStars: 2, milestoneJustReached: false });
    expect((await getRewards('a', DAY1)).totalStars).toBe(2);
  });

  test('children are kept separate (BR-19)', async () => {
    await addStars('a', M, DAY1);
    await addStars('b', 3, DAY1);
    expect(await getRewards('a', DAY1)).toMatchObject({ totalStars: M, milestoneReachedToday: true });
    expect(await getRewards('b', DAY1)).toMatchObject({ totalStars: 3, milestoneReachedToday: false });
    const keys = AsyncStorage.setItem.mock.calls.map(([k]) => k);
    expect(keys.every((k) => k.includes('/a') || k.includes('/b'))).toBe(true);
    expect(new Set(keys).size).toBe(2);
  });

  test('two concurrent adds are both counted', async () => {
    const [x, y] = await Promise.all([addStars('a', 2, DAY1), addStars('a', 3, DAY1)]);
    expect(x.totalStars).toBe(2);
    expect(y.totalStars).toBe(5);
    expect((await getRewards('a', DAY1)).totalStars).toBe(5);
  });

  test('a failed write does not block later adds', async () => {
    AsyncStorage.setItem.mockRejectedValueOnce(new Error('disk'));
    await expect(addStars('a', 2, DAY1)).rejects.toThrow('disk');
    expect((await addStars('a', 2, DAY1)).totalStars).toBe(2);
  });

  test('a corrupt record cannot be replaced by a new balance', async () => {
    AsyncStorage.getItem.mockResolvedValueOnce('{not json');
    await expect(getRewards('a', DAY1)).rejects.toThrow('Invalid reward history');
    AsyncStorage.getItem.mockResolvedValueOnce('{not json');
    await expect(addStars('a', 2, DAY1)).rejects.toThrow('Invalid reward history');
  });

  test('replaying an interrupted turn counts its stars once and keeps the next prompt', async () => {
    const play = { id: 'round', turn: 1, stars: 2, speech: {}, task: 'words' };
    await addStars('a', 2, DAY1, 'object_naming', play);
    await addStars('a', 2, DAY1, 'object_naming', play);
    expect((await getRewards('a', DAY1)).totalStars).toBe(2);
    const resume = { remaining: ['cat'], task: 'words', activity: 'object_naming' };
    await store.finishCheckpoint('a', play.id, resume);
    expect(await store.recoveryState('a')).toEqual({ drafts: [], continuations: [resume] });
    await addStars('a', 0, DAY1, 'object_naming', { ...play, id: 'new', stars: 0 });
    expect((await store.recoveryState('a')).continuations).toEqual([]);
  });

  test('map reads wait for queued writes, including stars earned on the last turn', async () => {
    const first = addStars('a', 1, DAY1, 'colour_matching');
    const second = addStars('a', 2, DAY1, 'blow_balloon');
    const last = addStars('a', 2, DAY1, 'colour_matching');
    const snapshot = await getRewards('a', DAY2);
    await Promise.all([first, second, last]);
    expect(snapshot).toMatchObject({ totalStars: 5, todayStars: 0, byActivity: { colour_matching: 3, blow_balloon: 2 } });
    expect((await getRewards('b', DAY2)).byActivity).toEqual({});
  });

  test('keeps old totals without inventing activity history', async () => {
    await AsyncStorage.setItem('@silent_screen/rewards/a', JSON.stringify({ totalStars: 24 }));
    await addStars('a', 2, DAY1, 'object_naming');
    const saved = await getRewards('a', DAY1);
    expect(saved.totalStars).toBe(26);
    expect(saved.byActivity).toEqual({ object_naming: 2 });
  });

  test('restoring the same profile twice keeps the original daily balance and activity totals', async () => {
    const progress = { totalStars: 14, todayStars: 1, activities: [{ activity: 'sound_imitation', starsEarned: 14 }] };
    await store.restoreRewards('a', progress, DAY1);
    await addStars('a', 2, DAY1, 'object_naming');
    await store.restoreRewards('a', progress, DAY1);
    expect(await getRewards('a', DAY1)).toEqual({
      totalStars: 16, todayStars: 3, milestoneReachedToday: false, byActivity: { sound_imitation: 14, object_naming: 2 },
    });
  });

  test('a late restore cannot replace earned stars or write after a profile change', async () => {
    await expect(store.restoreRewards('a', { childId: 'b', totalStars: 14 }, DAY1)).rejects.toThrow('profile mismatch');
    await Promise.all([addStars('a', 2, DAY1, 'blow_balloon'), store.restoreRewards('a', { totalStars: 14 }, DAY1)]);
    await store.restoreRewards('b', { totalStars: 14 }, DAY1, () => false);
    expect((await getRewards('a', DAY1)).totalStars).toBe(2);
    expect((await getRewards('b', DAY1)).totalStars).toBe(0);
  });

  test('an invalid breakdown cannot claim more stars than the saved total', async () => {
    await store.restoreRewards('a', { totalStars: 1, activities: [{ activity: 'colour_matching', starsEarned: 5 }] }, DAY1);
    expect((await getRewards('a', DAY1)).byActivity).toEqual({});
    await expect(addStars('a', 2, DAY1, 'unknown')).rejects.toThrow('Unknown game');
    expect((await getRewards('a', DAY1)).totalStars).toBe(1);
  });
});
