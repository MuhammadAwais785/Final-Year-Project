import { completionSticker, speechReceipt, trophySummary } from '../../backend/src/shared/trophyPolicy';
import { getPlayRewards, markPlaySynced, pendingPlayRewards, restorePlayRewards, savePlayReward } from '../src/modules/m03_games/playRewardStore';

jest.mock('@react-native-async-storage/async-storage', () => {
  const data = new Map();
  return { getItem: async (id) => data.get(id), setItem: async (id, value) => data.set(id, value) };
});

const childId = 'a';
const session = { childId, clientId: 's', activity: 'object_naming', level: 1, practiced: 6,
  partial: false, stars: 0, endedAt: 10000 };
const balloon = { childId, clientId: 'b1', mode: 'blow_balloon', turns: 3, stars: 6, endedAt: 20000 };

test('completion recognizes effort even with no matches, partial play gives no gold', () => {
  expect(completionSticker(session)).toBe('rabbit');
  expect(completionSticker({ ...session, practiced: 0 })).toBeNull();
  expect(completionSticker({ ...session, partial: true, stars: 8 })).toBeNull();
  expect(completionSticker({ ...balloon, turns: 2, stars: 4 })).toBeNull();
  expect(completionSticker({ ...balloon, mode: 'colour_touch', turns: 6 })).toBe('palette');
});

test('cache eviction, repeated sync and sibling profiles cannot duplicate a prize', () => {
  const summary = trophySummary({
    childId, trophyArchive: [speechReceipt(session)], sessions: [session, { ...session, childId: 'b', clientId: 'x' }],
    playRewards: [balloon, balloon, { ...balloon, childId: 'b', clientId: 'y' }],
  });
  expect(summary).toMatchObject({ goldStars: 2, stickers: { balloon: 1, rabbit: 1 } });
  expect(summary.milestones).toEqual([{ type: 'games', count: 1, at: session.endedAt }]);
});

test('daily badges reset at local midnight and repeat stickers accumulate', () => {
  const start = Date.UTC(2026, 11, 27, 18, 59);
  const sessions = Array.from({ length: 5 }, (_, i) => ({
    ...session, clientId: 'g-' + i, stars: 10, endedAt: start + i * 60000,
  }));
  const summary = trophySummary({ childId, sessions, now: start + 300000, tzOffsetMinutes: 300 });
  expect(summary).toMatchObject({ goldStars: 5, stickers: { rabbit: 5 }, dailyBadges: 2, today: 40 });
  expect(summary.milestones[0]).toMatchObject({ type: 'games', count: 5 });
});

test('a local receipt stays pending until acknowledged and cannot be restored for another child', async () => {
  await Promise.all([savePlayReward(balloon), savePlayReward(balloon)]);
  await restorePlayRewards(childId, [balloon]);
  expect(await pendingPlayRewards(childId)).toHaveLength(1);
  await markPlaySynced(childId, [balloon.clientId]);
  expect(await pendingPlayRewards(childId)).toHaveLength(0);
  expect(await getPlayRewards(childId)).toHaveLength(1);
  await expect(restorePlayRewards('other', [balloon])).rejects.toThrow();
  expect(await getPlayRewards('other')).toEqual([]);
});
