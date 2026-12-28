// FR-8 and UC-14. Answer stars and completion gold are different rewards.
// Both the phone and Node rebuild the collection from immutable round IDs.
const { ACTIVITIES, LEVELS, ROUND_SIZE } = require('./practiceCatalog');

const BALLOON = 'blow_balloon';
const TOUCH = 'colour_touch';
const BALLOON_COUNT = 3;
const DAILY_STARS = 10;
const STREAK_LENGTH = 3;
const MILESTONES = [1, 5, 10, 25];
const STICKERS = {
  [ACTIVITIES.OBJECT_NAMING]: ['rabbit', 'turtle', 'elephant'],
  [ACTIVITIES.COLOUR_MATCHING]: ['butterfly', 'kite', 'umbrella'],
  [ACTIVITIES.SOUND_IMITATION]: ['duck', 'bird', 'parrot'],
  [TOUCH]: ['palette'],
  [BALLOON]: ['balloon']
};

function validPlayReward(record) {
  if (!record || ![TOUCH, BALLOON].includes(record.mode)) return false;
  const { turns, stars, endedAt, clientId } = record;
  if (record.durationMs !== undefined && (!Number.isSafeInteger(record.durationMs) ||
      record.durationMs < 0 || record.durationMs > endedAt)) return false;
  const balloon = record.mode === BALLOON;
  return typeof clientId === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(clientId) &&
    Number.isSafeInteger(endedAt) && endedAt > 0 && endedAt <= 253402300799999 &&
    Number.isInteger(turns) && turns > 0 && turns <= (balloon ? BALLOON_COUNT : ROUND_SIZE) &&
    Number.isInteger(stars) && stars >= (balloon ? 2 * turns : turns) && stars <= 2 * turns;
}

function completionSticker(record) {
  if (record?.mode) {
    if (!validPlayReward(record)) return null;
    const length = record.mode === TOUCH ? ROUND_SIZE : BALLOON_COUNT;
    return record.turns === length ? STICKERS[record.mode][0] : null;
  }
  if (record?.partial !== false || !Number.isInteger(record.practiced) || record.practiced < 1 ||
      !Object.values(ACTIVITIES).includes(record.activity)) return null;
  const level = record.level ?? 1;
  return LEVELS.includes(level) ? STICKERS[record.activity][level - 1] : null;
}

// Compact receipts let the phone discard old synced attempts without losing
// stickers, dates or the answer stars that went towards a daily badge.
function speechReceipt(session) {
  return [session.clientId, session.activity, session.endedAt, session.stars, completionSticker(session), session.childId];
}

function trophySummary({ childId, sessions = [], trophyArchive = [], playRewards = [],
  tzOffsetMinutes = 0, now = Date.now() } = {}) {
  const receipts = new Map();
  const forChild = (record) => record && (!childId || record.childId === childId);
  const put = (key, activity, at, stars, sticker) => {
    if (!Number.isFinite(at) || at > now || !Number.isInteger(stars) || stars < 0) return;
    receipts.set(key, { activity, at, stars, sticker });
  };
  for (const item of trophyArchive) {
    if (!Array.isArray(item)) continue;
    const [id, activity, at, stars, sticker, owner] = item;
    if ((childId && owner !== childId) || !id || !Object.values(ACTIVITIES).includes(activity) ||
        (sticker !== null && !STICKERS[activity].includes(sticker))) continue;
    put('s-' + id, activity, at, stars, sticker);
  }
  for (const s of sessions) {
    if (!forChild(s) || !s.clientId || !Object.values(ACTIVITIES).includes(s.activity)) continue;
    put('s-' + s.clientId, s.activity, s.endedAt, s.stars ?? 0, completionSticker(s));
  }
  for (const play of playRewards) {
    if (!forChild(play) || !validPlayReward(play)) continue;
    const activity = play.mode === TOUCH ? ACTIVITIES.COLOUR_MATCHING : BALLOON;
    put('p-' + play.clientId, activity, play.endedAt, play.stars, completionSticker(play));
  }

  const days = new Map();
  const stickers = {};
  const byActivity = {};
  const milestones = [];
  const recent = [];
  let goldStars = 0;
  let dailyBadges = 0;
  const dayKey = (at) => Math.floor((at + tzOffsetMinutes * 60000) / 86400000);
  for (const { activity, sticker, at, stars } of [...receipts.values()].sort((a, b) => a.at - b.at)) {
    const key = dayKey(at);
    const before = days.get(key) || 0;
    days.set(key, before + stars);
    if (before < DAILY_STARS && before + stars >= DAILY_STARS) {
      dailyBadges++;
      milestones.push({ type: 'daily', at });
    }
    if (!sticker) continue;
    goldStars++;
    stickers[sticker] = (stickers[sticker] || 0) + 1;
    const album = byActivity[activity] ?? { count: 0, stickers: {} };
    album.count++;
    album.stickers[sticker] = (album.stickers[sticker] || 0) + 1;
    byActivity[activity] = album;
    recent.push({ at, sticker, activity });
    if (MILESTONES.includes(goldStars)) milestones.push({ type: 'games', count: goldStars, at });
  }
  return { goldStars, stickers, byActivity, dailyBadges, today: days.get(dayKey(now)) || 0,
    recent: recent.slice(-5).reverse(), milestones: milestones.reverse() };
}

module.exports = {
  BALLOON, TOUCH, BALLOON_COUNT, DAILY_STARS, STREAK_LENGTH, STICKERS, MILESTONES,
  validPlayReward, completionSticker, speechReceipt, trophySummary
};
