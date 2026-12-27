import AsyncStorage from '@react-native-async-storage/async-storage';
import { ACTIVITIES, BLOW, GAME } from '../../utils/constants';
import createKeyedQueue from '../../utils/createKeyedQueue';
import { dayOf } from '../../utils/helpers';

/**
 * Star totals on the phone, per child (FR-6, FR-8). Every key holds the child id, and nothing
 * here reads another child's data (BR-19). Stars are only ever added, never taken away,
 * so there is deliberately no subtract function.
 */
const rewardsKey = (childId) => `@silent_screen/rewards/${childId}`;

const SPEECH = Object.values(ACTIVITIES);
const GAMES = [...SPEECH, BLOW.ACTIVITY];
const EMPTY = { totalStars: 0, todayStars: 0, day: null, byActivity: {} };
const count = (n) => (Number.isSafeInteger(n) && n > 0 ? n : 0);
const enqueue = createKeyedQueue();

// Earlier versions only kept a total. Unattributed stars stay in that total.
// Never guess a game from the remainder or assign the same stars twice.
function breakdown(source, total) {
  const result = {};
  let sum = 0;
  for (const id of GAMES) {
    const stars = count(source?.[id]);
    if (stars) result[id] = stars;
    sum += stars;
  }
  return sum <= total ? result : {};
}

// A damaged record reads as empty, so it can never block saving stars.
async function read(childId) {
  const raw = await AsyncStorage.getItem(rewardsKey(childId));
  if (!raw) return EMPTY;
  try {
    const s = JSON.parse(raw);
    const totalStars = count(s?.totalStars);
    return {
      totalStars, todayStars: Math.min(totalStars, count(s?.todayStars)),
      day: typeof s?.day === 'string' ? s.day : null,
      byActivity: breakdown(s?.byActivity, totalStars),
    };
  } catch {
    return EMPTY;
  }
}

const view = (stored, now) => {
  const todayStars = stored.day === dayOf(now) ? stored.todayStars : 0;
  return { totalStars: stored.totalStars, todayStars, milestoneReachedToday: todayStars >= GAME.DAILY_MILESTONE_STARS,
    byActivity: { ...stored.byActivity } };
};

// Home can regain focus before the last turn has been written.
export function getRewards(childId, now = Date.now()) {
  return enqueue(childId, async () => view(await read(childId), now));
}

/** Adds stars to the total and today's count. milestoneJustReached is true only on the call that crosses the daily goal. */
export function addStars(childId, stars, now = Date.now(), activity) {
  if (!childId) return Promise.reject(new Error('childId required'));
  if (activity != null && !GAMES.includes(activity)) return Promise.reject(new Error('Unknown game'));
  return enqueue(childId, async () => {
    const stored = await read(childId);
    const before = view(stored, now);
    if (!count(stars)) return { ...before, milestoneJustReached: false };
    const byActivity = { ...stored.byActivity };
    if (activity) byActivity[activity] = (byActivity[activity] ?? 0) + stars;
    const next = { totalStars: stored.totalStars + stars, todayStars: before.todayStars + stars, day: dayOf(now), byActivity };
    await AsyncStorage.setItem(rewardsKey(childId), JSON.stringify(next));
    const after = view(next, now);
    return { ...after, milestoneJustReached: !before.milestoneReachedToday && after.milestoneReachedToday };
  });
}

// A restore seeds an empty phone. It is not a new reward earned today.
// Recheck the balance inside the queue in case the child played during sync.
export function restoreRewards(childId, progress, now = Date.now(), isActive = () => true) {
  if (!childId) return Promise.reject(new Error('childId required'));
  if (progress?.childId != null && progress.childId !== childId) return Promise.reject(new Error('Reward profile mismatch'));
  return enqueue(childId, async () => {
    const totalStars = count(progress?.totalStars);
    if (!totalStars || (await read(childId)).totalStars || !isActive()) return;
    const rows = Array.isArray(progress.activities) ? progress.activities : [];
    const source = {};
    for (const row of rows) {
      if (SPEECH.includes(row?.activity)) source[row.activity] = row.starsEarned;
    }
    for (const id of GAMES) {
      const extra = count(progress.playStars?.[id]);
      if (extra) source[id] = count(source[id]) + extra;
    }
    const stored = {
      totalStars, todayStars: Math.min(totalStars, count(progress.todayStars)), day: dayOf(now),
      byActivity: breakdown(source, totalStars),
    };
    await AsyncStorage.setItem(rewardsKey(childId), JSON.stringify(stored));
  });
}
