import AsyncStorage from '@react-native-async-storage/async-storage';
import { ACTIVITIES, LEVELS, SESSIONS } from '../../utils/constants';
import createKeyedQueue from '../../utils/createKeyedQueue';
import { createClientId } from '../../utils/helpers';
import { retainGoalHistory } from '../m01_onboarding/goalHistory';
import { focusSessionId } from '../../../../backend/src/shared/soundSessions';
import { compactLevelRounds } from '../../../../backend/src/shared/levelProgress';
import { BANDS } from '../../../../backend/src/shared/practiceCatalog';
import { speechReceipt } from '../../../../backend/src/shared/trophyPolicy';
import { summarize } from './round';

/**
 * Finished and part-finished game rounds on the phone, per child (UC-5 POST-1, Table 4.2).
 * Kept for the later sync; only the oldest synced sessions past the cap are ever deleted, never an unsynced one.
 * Only the fields below are stored: never audio and never what was heard (BR-20).
 */
const sessionsKey = (childId) => `@silent_screen/sessions/${childId}`;

// The record shape lives here only, so a change agreed for the sync is a one-place edit.
// The child's local total keeps earned stars even when play stops mid-round (BR-28).
const toSession = (childId, { activity, level, startedAt, endedAt, partial, round, focused, contentBand }) => {
  const { stars, practiced, correct } = summarize(round);
  const id = createClientId();
  return {
    clientId: focused && activity === ACTIVITIES.SOUND_IMITATION ? focusSessionId(id) : id,
    childId,
    activity,
    ...(BANDS.includes(contentBand) ? { contentBand } : {}),
    ...(LEVELS.includes(level) ? { level } : {}),
    startedAt,
    endedAt,
    stars,
    practiced,
    correct,
    partial: !!partial,
    synced: false,
  };
};
const toAttempt = (sessionClientId, a) => ({
  sessionClientId, promptId: a.promptId, status: a.status, score: a.score, hintLevel: a.hintLevel, at: a.at,
  // Local feedback metadata. The sync allowlist still sends only the level used to answer.
  ...(Number.isInteger(a.shownHintLevel) ? { shownHintLevel: a.shownHintLevel } : {}),
  ...(a.outcome === 'completed_with_support' ? { outcome: a.outcome } : {}),
  ...(a.judgedBy ? { judgedBy: a.judgedBy } : {}), // 'parent' in helper mode; kept on the phone (sync sends its own fields)
});

const EMPTY = { sessions: [], attempts: [], earlier: [], levelArchive: [], trophyArchive: [] };

// A damaged record reads as empty, so it can never block saving.
async function read(childId) {
  const raw = await AsyncStorage.getItem(sessionsKey(childId));
  if (!raw) return EMPTY;
  try {
    const s = JSON.parse(raw);
    const ok = (x) => x && typeof x === 'object';
    return {
      sessions: Array.isArray(s?.sessions) ? s.sessions.filter((x) => ok(x) && x.clientId) : [],
      attempts: Array.isArray(s?.attempts) ? s.attempts.filter(ok) : [],
      levelArchive: Array.isArray(s?.levelArchive) ? s.levelArchive : [],
      trophyArchive: Array.isArray(s?.trophyArchive) ? s.trophyArchive.filter(Array.isArray) : [],
      earlier: Array.isArray(s?.earlier) ? s.earlier : [],
    };
  } catch {
    return EMPTY;
  }
}

// Writes for one child run one after another, so two quick saves cannot overwrite each other.
const enqueue = createKeyedQueue();

const write = (childId, data) => AsyncStorage.setItem(sessionsKey(childId), JSON.stringify(data));

// Past the cap, drop the oldest synced sessions only; an unsynced session is never lost.
function trim(sessions) {
  let extra = sessions.length - SESSIONS.MAX_PER_CHILD;
  if (extra <= 0) return sessions;
  return sessions.filter((s) => {
    if (extra > 0 && s.synced) { extra -= 1; return false; }
    return true;
  });
}

async function writeHistory(childId, allSessions, attempts, { earlier, levelArchive, trophyArchive }) {
  const sessions = trim(allSessions);
  const kept = new Set(sessions.map((s) => s.clientId));
  const dropped = allSessions.filter((s) => !kept.has(s.clientId));
  // If optional goal storage is unreadable, keep the full data for the next write.
  const retained = await retainGoalHistory(childId, earlier, dropped, attempts, kept).catch(() => null);
  if (!retained) return write(childId, { sessions: allSessions, attempts, earlier, levelArchive, trophyArchive });
  // Replayed restore pages may contain rounds that are already archived.
  // De-duplicate by session ID, exactly as the cloud does.
  if (dropped.length) {
    const archive = new Map(levelArchive.filter((r) => r?.clientId && !kept.has(r.clientId)).map((r) => [r.clientId, r]));
    for (const row of compactLevelRounds(dropped, attempts, childId)) archive.set(row.clientId, row);
    levelArchive = [...archive.values()];
    const receipts = new Map(trophyArchive.filter(([id]) => !kept.has(id)).map((row) => [row[0], row]));
    for (const session of dropped) receipts.set(session.clientId, speechReceipt(session));
    trophyArchive = [...receipts.values()];
  }
  return write(childId, {
    sessions, attempts: attempts.filter((a) => kept.has(a.sessionClientId)), earlier: retained, levelArchive, trophyArchive,
  });
}

/** Saves one round as a session plus its attempts and returns the session. */
export function saveSession(childId, input) {
  if (!childId) return Promise.reject(new Error('childId required'));
  if (!Object.values(ACTIVITIES).includes(input?.activity)) return Promise.reject(new Error('known activity required'));
  return enqueue(childId, async () => {
    const stored = await read(childId);
    const session = toSession(childId, input);
    const attempts = (input.round.attemptLog ?? []).map((a) => toAttempt(session.clientId, a));
    await writeHistory(childId, [...stored.sessions, session], [...stored.attempts, ...attempts], stored);
    return session;
  });
}

/** Read both collections from the same storage revision. */
export async function getPracticeHistory(childId) {
  if (!childId) return EMPTY;
  const { sessions, ...history } = await enqueue(childId, () => read(childId));
  return { ...history, sessions: [...sessions].reverse() };
}

/** Sessions for one child, newest first. */
export async function getSessions(childId) {
  return (await getPracticeHistory(childId)).sessions;
}

/** Sessions not yet synced, oldest first, with their attempts, for the sync. */
export async function getUnsynced(childId) {
  if (!childId) return { sessions: [], attempts: [] };
  const { sessions, attempts } = await enqueue(childId, () => read(childId));
  const pending = sessions.filter((s) => !s.synced);
  const ids = new Set(pending.map((s) => s.clientId));
  return { sessions: pending, attempts: attempts.filter((a) => ids.has(a.sessionClientId)) };
}

/** Flags sessions as synced. Keeps them: nothing is deleted. */
export function markSynced(childId, clientIds) {
  if (!childId) return Promise.reject(new Error('childId required'));
  const ids = new Set(clientIds ?? []);
  return enqueue(childId, async () => {
    const stored = await read(childId);
    await write(childId, { ...stored, sessions: stored.sessions.map((s) => (ids.has(s.clientId) ? { ...s, synced: true } : s)) });
  });
}

/**
 * Merges synced sessions restored from the backend onto this phone (BR-20 metadata only).
 * Keeps all existing local unsynced/synced sessions untouched and restores oldest-first order for M-06 levels.
 */
export function mergeSyncedSessions(childId, remoteSessions = [], remoteAttempts = []) {
  if (!childId || !Array.isArray(remoteSessions) || remoteSessions.length === 0) return Promise.resolve(0);
  const allowedActivities = new Set(Object.values(ACTIVITIES));
  return enqueue(childId, async () => {
    const stored = await read(childId);
    const existingIds = new Set(stored.sessions.map((s) => s.clientId));
    const additions = remoteSessions
      .filter((s) => {
        if (!s?.clientId || s.childId !== childId || existingIds.has(s.clientId) || !allowedActivities.has(s.activity)) return false;
        existingIds.add(s.clientId);
        return true;
      })
      .map((s) => ({
        clientId: s.clientId,
        childId,
        activity: s.activity,
        ...(BANDS.includes(s.contentBand) ? { contentBand: s.contentBand } : {}),
        ...(LEVELS.includes(s.level) ? { level: s.level } : {}),
        startedAt: Number(s.startedAt) || 0,
        endedAt: Number(s.endedAt) || 0,
        stars: Number(s.stars) || 0,
        practiced: Number(s.practiced) || 0,
        correct: Number(s.correct) || 0,
        partial: Boolean(s.partial),
        synced: true,
      }));
    const restoredIds = new Set(remoteSessions.filter((s) => s?.childId === childId).map((s) => s.clientId));
    const keyOf = (a) => JSON.stringify([a.sessionClientId, a.promptId, a.at]);
    const seen = new Set(stored.attempts.map(keyOf));
    const restored = [];
    for (const a of remoteAttempts) {
      if (!restoredIds.has(a?.sessionClientId) || !a.promptId || !Number.isFinite(a.at) || seen.has(keyOf(a))) continue;
      seen.add(keyOf(a));
      restored.push(toAttempt(a.sessionClientId, a));
    }
    if (!additions.length && !restored.length) return 0;

    const combined = [...additions, ...stored.sessions].sort(
      (a, b) => (a.endedAt || a.startedAt || 0) - (b.endedAt || b.startedAt || 0),
    );
    await writeHistory(childId, combined, [...stored.attempts, ...restored], stored);
    return additions.length;
  });
}
