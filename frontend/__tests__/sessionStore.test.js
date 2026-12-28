import { trophySummary } from '../../backend/src/shared/trophyPolicy';
import { soundHistory } from '../test-utils/levelHistory';
import { summarizeActivityLevels } from '../src/modules/m06_difficulty/nextDifficulty';
import * as store from '../src/modules/m03_games/sessionStore';
import { createRound, applyResult } from '../src/modules/m03_games/round';
import { ACTIVITIES, SESSIONS } from '../src/utils/constants';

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

const { saveSession, getSessions, getUnsynced, markSynced } = store;

// A round with one wrong try then a right one; the result carries a 'heard' field that must never be kept.
function sampleRound() {
  let state = createRound(['cat', 'dog']);
  state = applyResult(state, { status: 'incorrect', score: 0.1, heard: 'secret words' }, 10).state;
  state = applyResult(state, { status: 'recognized', score: 0.9 }, 20).state;
  return state;
}
const input = (over = {}) => ({ activity: ACTIVITIES.OBJECT_NAMING, startedAt: 1, endedAt: 30, partial: false, round: sampleRound(), ...over });

beforeEach(() => AsyncStorage.clear());

describe('sessionStore', () => {
  test('saves the session shape and returns it', async () => {
    const s = await saveSession('a', input());
    expect(s).toEqual({
      clientId: expect.any(String), childId: 'a', activity: 'object_naming', startedAt: 1, endedAt: 30,
      stars: 2, practiced: 1, correct: 1, partial: false, synced: false,
    });
    expect(await getSessions('a')).toEqual([s]);
  });

  test('a read issued during a save sees that round and a failed write does not block the next one', async () => {
    AsyncStorage.setItem.mockRejectedValueOnce(new Error('storage full'));
    const failed = saveSession('a', input());
    const next = saveSession('a', input({ endedAt: 42 }));
    const history = store.getPracticeHistory('a');
    const pending = getUnsynced('a');
    const other = getSessions('b');

    await expect(failed).rejects.toThrow('storage full');
    const saved = await next;
    expect((await history).sessions).toEqual([saved]);
    expect((await pending).sessions).toEqual([saved]);
    expect(await other).toEqual([]);
  });

  test('focus keeps stars and linked attempts without promoting a level after a sync restore', async () => {
    const round = applyResult(createRound(['ma']), { status: 'recognized', score: 100 }, 10).state;
    const saved = await saveSession('a', input({ activity: 'sound_imitation', level: 1, focused: true, round }));
    const pending = await getUnsynced('a');
    expect(saved.stars).toBe(2);
    expect(pending.attempts[0].sessionClientId).toBe(saved.clientId);
    await AsyncStorage.clear();
    await store.mergeSyncedSessions('a', pending.sessions, pending.attempts);
    const levels = summarizeActivityLevels({ ...await store.getPracticeHistory('a'), childId: 'a' });
    expect(levels.find((l) => l.activity === 'sound_imitation')).toMatchObject({ mastered: 0, lastEvaluation: null });
    expect((await store.getPracticeHistory('a')).attempts).toHaveLength(1);
  });

  test('the sync cache keeps earned progress after trimming and repeated restores', async () => {
    const { sessions, attempts, childId } = soundHistory();
    const more = Array.from({ length: SESSIONS.MAX_PER_CHILD }, (_, i) => ({
      ...sessions[0], clientId: 'short-' + i, endedAt: 10000 + i, partial: true,
    }));
    await store.mergeSyncedSessions(childId, [...sessions, ...more], attempts);
    await store.mergeSyncedSessions(childId, sessions, attempts);
    const history = await store.getPracticeHistory(childId);
    expect(history.sessions).toHaveLength(SESSIONS.MAX_PER_CHILD);
    expect(history.levelArchive).toHaveLength(4);
    expect(trophySummary({ ...history, childId })).toMatchObject({ goldStars: 4, stickers: { duck: 4 } });
    const levels = summarizeActivityLevels({ ...history, childId, age: 5 });
    expect(levels.find((l) => l.activity === 'sound_imitation').level).toBe(2);
  });

  test('stores attempts with only the agreed fields and no heard text', async () => {
    const s = await saveSession('a', input());
    const { attempts } = await getUnsynced('a');
    expect(attempts).toEqual([
      { sessionClientId: s.clientId, promptId: 'cat', status: 'incorrect', score: 0.1, hintLevel: 0, at: 10 },
      { sessionClientId: s.clientId, promptId: 'cat', status: 'recognized', score: 0.9, hintLevel: 0, at: 20 },
    ]);
    const raw = [...AsyncStorage.setItem.mock.calls].pop()[1];
    expect(raw).not.toMatch(/heard|secret/);
  });

  test('keeps the displayed hint even when the child exits before the next attempt', async () => {
    const first = applyResult(createRound(['cat']), { status: 'incorrect' }, 10);
    const { state } = applyResult(first.state, { status: 'no_response' }, 20);
    await saveSession('a', input({ round: state, partial: true }));
    const attempts = (await store.getPracticeHistory('a')).attempts;
    expect(attempts[0].shownHintLevel).toBeUndefined();
    expect(attempts[1]).toMatchObject({ hintLevel: 0, shownHintLevel: 1 });
  });

  test('stores full support separately from the recognizer decision', async () => {
    let round = createRound(['cat']);
    for (let i = 1; i <= 5; i++) round = applyResult(round, { status: 'incorrect' }, i).state;
    const saved = await saveSession('a', input({ round }));
    expect(saved).toMatchObject({ correct: 0, stars: 0, practiced: 1 });
    expect((await store.getPracticeHistory('a')).attempts[4]).toMatchObject({
      outcome: 'completed_with_support', status: 'incorrect', hintLevel: 3,
    });
  });

  test('partial flag is kept', async () => {
    expect((await saveSession('a', input({ partial: true }))).partial).toBe(true);
  });

  test('sessions are per child', async () => {
    await saveSession('a', input());
    await saveSession('b', input({ activity: ACTIVITIES.COLOUR_MATCHING }));
    expect(await getSessions('a')).toHaveLength(1);
    expect((await getSessions('b'))[0].activity).toBe('colour_matching');
    expect(await getSessions('c')).toEqual([]);
  });

  test('newest first', async () => {
    await saveSession('a', input({ endedAt: 1 }));
    await saveSession('a', input({ endedAt: 2 }));
    expect((await getSessions('a')).map((s) => s.endedAt)).toEqual([2, 1]);
  });

  test('unsynced and markSynced keep everything', async () => {
    const one = await saveSession('a', input());
    const two = await saveSession('a', input());
    await markSynced('a', [one.clientId]);
    const pending = await getUnsynced('a');
    expect(pending.sessions.map((s) => s.clientId)).toEqual([two.clientId]);
    expect(pending.attempts.every((a) => a.sessionClientId === two.clientId)).toBe(true);
    const all = await getSessions('a');
    expect(all).toHaveLength(2);
    expect(all.find((s) => s.clientId === one.clientId).synced).toBe(true);
    await markSynced('a', undefined);
    expect(await getSessions('a')).toHaveLength(2);
  });

  test('cap drops the oldest synced sessions and their attempts', async () => {
    const first = await saveSession('a', input());
    await markSynced('a', [first.clientId]);
    for (let i = 0; i < SESSIONS.MAX_PER_CHILD; i++) await saveSession('a', input());
    const all = await getSessions('a');
    expect(all).toHaveLength(SESSIONS.MAX_PER_CHILD);
    expect(all.some((s) => s.clientId === first.clientId)).toBe(false);
    const { attempts } = await getUnsynced('a');
    expect(attempts.some((a) => a.sessionClientId === first.clientId)).toBe(false);
    expect(attempts).toHaveLength(SESSIONS.MAX_PER_CHILD * 2);
  });

  test('cap never drops an unsynced session, even an old one', async () => {
    const synced = await saveSession('a', input());
    const oldest = await saveSession('a', input());
    await markSynced('a', [synced.clientId]);
    for (let i = 0; i < SESSIONS.MAX_PER_CHILD; i++) await saveSession('a', input());
    const ids = (await getSessions('a')).map((s) => s.clientId);
    expect(ids).toContain(oldest.clientId);
    expect(ids).not.toContain(synced.clientId);
  });

  test('when every session is unsynced, nothing is dropped past the cap', async () => {
    for (let i = 0; i < SESSIONS.MAX_PER_CHILD + 1; i++) await saveSession('a', input());
    const pending = await getUnsynced('a');
    expect(pending.sessions).toHaveLength(SESSIONS.MAX_PER_CHILD + 1);
    expect(pending.attempts).toHaveLength((SESSIONS.MAX_PER_CHILD + 1) * 2);
  });

  test('markSynced with unknown ids changes nothing', async () => {
    const s = await saveSession('a', input());
    await markSynced('a', ['nope']);
    expect((await getUnsynced('a')).sessions.map((x) => x.clientId)).toEqual([s.clientId]);
  });

  test('damaged entries inside the list are skipped, not crashed on', async () => {
    await AsyncStorage.setItem('@silent_screen/sessions/a', JSON.stringify({ sessions: [null, 3, { clientId: 'x', synced: false }], attempts: [null] }));
    const pending = await getUnsynced('a');
    expect(pending.sessions.map((s) => s.clientId)).toEqual(['x']);
    await expect(markSynced('a', ['x'])).resolves.toBeUndefined();
    await saveSession('a', input());
    expect(await getSessions('a')).toHaveLength(2);
  });

  test('damaged data reads as empty and can be saved over', async () => {
    await AsyncStorage.setItem('@silent_screen/sessions/a', '{not json');
    expect(await getSessions('a')).toEqual([]);
    await AsyncStorage.setItem('@silent_screen/sessions/a', JSON.stringify({ sessions: 5 }));
    expect(await getSessions('a')).toEqual([]);
    await saveSession('a', input());
    expect(await getSessions('a')).toHaveLength(1);
  });

  test('rejects a missing childId or a missing or unknown activity', async () => {
    await expect(saveSession('', input())).rejects.toThrow();
    await expect(saveSession('a', input({ activity: undefined }))).rejects.toThrow();
    await expect(saveSession('a', input({ activity: 'karaoke' }))).rejects.toThrow();
    await expect(markSynced(undefined, [])).rejects.toThrow();
    expect(await getSessions('a')).toEqual([]);
  });

  test('two concurrent saves are both kept', async () => {
    await Promise.all([saveSession('a', input()), saveSession('a', input())]);
    expect(await getSessions('a')).toHaveLength(2);
    expect((await getUnsynced('a')).attempts).toHaveLength(4);
  });

  test('a cancelled restore and a late cloud copy cannot change pending answers', async () => {
    const saved = await saveSession('a', input());
    const pending = await getUnsynced('a');
    await store.mergeSyncedSessions('a', [saved], [
      { sessionClientId: saved.clientId, promptId: 'ball', status: 'recognized', score: 90, hintLevel: 0, at: 99 },
    ]);
    const inactive = () => false;
    await store.mergeSyncedSessions('a', [{ ...saved, clientId: 'late' }], [], inactive);
    await markSynced('a', [saved.clientId], inactive);
    expect(await getUnsynced('a')).toEqual(pending);
    expect(await getSessions('a')).toEqual([saved]);
  });

  test('mergeSyncedSessions restores remote sessions without duplicating or discarding unsynced local ones', async () => {
    const local = await saveSession('a', input({ endedAt: 50, level: 2 }));
    const count = await store.mergeSyncedSessions('a', [
      {
        clientId: 'remote-1',
        childId: 'a',
        activity: ACTIVITIES.SOUND_IMITATION,
        level: 1,
        startedAt: 10,
        endedAt: 20,
        stars: 6,
        practiced: 3,
        correct: 3,
        partial: false,
      },
      { ...local, synced: true },
    ]);

    expect(count).toBe(1);
    const all = await getSessions('a');
    expect(all.map((s) => s.clientId)).toEqual([local.clientId, 'remote-1']);
    expect(all.find((s) => s.clientId === 'remote-1')).toMatchObject({ synced: true, level: 1 });
    expect((await getUnsynced('a')).sessions.map((s) => s.clientId)).toEqual([local.clientId]);
  });
});
