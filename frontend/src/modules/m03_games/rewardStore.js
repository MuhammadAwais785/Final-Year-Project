import AsyncStorage from '../../storage/protectedStorage';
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

// Never replace unreadable history with a zero balance.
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
      drafts: Array.isArray(s?.drafts) ? s.drafts : [],
      continuations: Array.isArray(s?.continuations) ? s.continuations : [],
    };
  } catch {
    throw new Error('Invalid reward history');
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
export function addStars(childId, stars, now = Date.now(), activity, checkpoint) {
  if (!childId) return Promise.reject(new Error('childId required'));
  if (activity != null && !GAMES.includes(activity)) return Promise.reject(new Error('Unknown game'));
  return enqueue(childId, async () => {
    const stored = await read(childId);
    const before = view(stored, now);
    const drafts = stored.drafts || [];
    const previous = checkpoint && drafts.find((draft) => draft.id === checkpoint.id);
    if (previous && previous.turn >= checkpoint.turn) return { ...before, milestoneJustReached: false };
    // A checkpoint carries the cumulative amount. A failed turn write is recovered by the next one.
    if (checkpoint) stars = Math.max(0, checkpoint.stars - (previous?.stars ?? 0));
    if (!checkpoint && !count(stars)) return { ...before, milestoneJustReached: false };
    const byActivity = { ...stored.byActivity };
    if (activity && stars) byActivity[activity] = (byActivity[activity] ?? 0) + stars;
    const next = { totalStars: stored.totalStars + stars, todayStars: before.todayStars + stars, day: dayOf(now), byActivity };
    if (stored.continuations?.length) {
      next.continuations = stored.continuations.filter((row) =>
        !checkpoint?.speech || row.activity !== activity || row.task !== checkpoint.task);
    }
    if (checkpoint || drafts.length) {
      next.drafts = checkpoint ? [...drafts.filter((item) => item.id !== checkpoint.id), checkpoint] : drafts;
    }
    await AsyncStorage.setItem(rewardsKey(childId), JSON.stringify(next));
    const after = view(next, now);
    return { ...after, milestoneJustReached: !before.milestoneReachedToday && after.milestoneReachedToday };
  });
}

export function recoveryState(childId) {
  return enqueue(childId, async () => {
    const { drafts = [], continuations = [] } = await read(childId);
    return { drafts, continuations };
  });
}

export function finishCheckpoint(childId, id, resume) {
  if (!childId || !id) return Promise.resolve();
  return enqueue(childId, async () => {
    const stored = await read(childId);
    if (!stored.drafts?.some((row) => row.id === id)) return;
    stored.drafts = stored.drafts.filter((row) => row.id !== id);
    if (resume) {
      const others = stored.continuations.filter((row) => row.activity !== resume.activity || row.task !== resume.task);
      stored.continuations = [...others, resume];
    }
    await AsyncStorage.setItem(rewardsKey(childId), JSON.stringify(stored));
  });
}

// A restored total is not a new reward earned today.
// Recheck the balance inside the queue in case the child played during sync.
export function restoreRewards(childId, progress, now = Date.now(), isActive = () => true) {
  if (!childId) return Promise.reject(new Error('childId required'));
  if (progress?.childId != null && progress.childId !== childId) return Promise.reject(new Error('Reward profile mismatch'));
  return enqueue(childId, async () => {
    const totalStars = count(progress?.totalStars);
    const current = await read(childId);
    // Never add a cloud total to local earnings. Pending turns already contribute
    // to the local balance and the merged server total will include them later.
    if (current.totalStars && progress.childId !== childId) return;
    if (!totalStars || current.totalStars > totalStars || current.drafts?.length || !isActive()) return;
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
      totalStars, todayStars: Math.min(totalStars, Math.max(view(current, now).todayStars, count(progress.todayStars))), day: dayOf(now),
      byActivity: breakdown(source, totalStars),
      ...(current.continuations?.length ? { continuations: current.continuations } : {}),
    };
    await AsyncStorage.setItem(rewardsKey(childId), JSON.stringify(stored));
  });
}
