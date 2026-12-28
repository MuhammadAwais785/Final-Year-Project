import { ACTIVITIES, practiceIds } from '../../backend/src/shared/practiceCatalog';
import { compactLevelRounds } from '../../backend/src/shared/levelProgress';
import { soundHistory } from '../test-utils/levelHistory';
import { includePending, summarizeActivityLevels, wordsToReview } from '../src/modules/m06_difficulty/nextDifficulty';

const ACTIVITY = ACTIVITIES.OBJECT_NAMING;
const sound = (history) => summarizeActivityLevels(history).find((row) => row.activity === ACTIVITIES.SOUND_IMITATION);
const cycle = ['nature', 'nature', 'speech', 'speech'];
const miss = { status: 'incorrect', score: 0 };

describe('progressive levels (FR-9, BR-14, BR-18)', () => {
  test.each([ACTIVITY, ACTIVITIES.COLOUR_MATCHING])('only unlocks %s after all age-specific targets', (activity) => {
    const age = 5;
    const pool = practiceIds(activity, 1, age);
    const sessions = [];
    const attempts = [];
    const level = () => summarizeActivityLevels({ age, sessions, attempts }).find((row) => row.activity === activity);
    // Fill a six-card round from the start of the list when the last group is short.
    for (let pass = 0; pass < 2; pass++) {
      for (let start = 0; start < pool.length; start += 6) {
        expect(level().level).toBe(1);
        const clientId = 'r-' + sessions.length;
        const at = 100 * (sessions.length + 1);
        sessions.push({ clientId, childId: 'c-1', activity, level: 1, partial: false, practiced: 6, endedAt: at + 20 });
        for (let i = 0; i < 6; i++) {
          attempts.push({ sessionClientId: clientId, promptId: pool[(start + i) % pool.length],
            at: at + i, status: 'recognized', hintLevel: 0, score: 90 });
        }
      }
    }
    expect(level()).toMatchObject({ level: 2, unlocked: [1, 2],
      mastered: activity === ACTIVITIES.COLOUR_MATCHING ? pool.length : 0 });
  });

  test('round totals alone and repeating just one mode cannot unlock the next level', () => {
    expect(sound({ ...soundHistory(), attempts: [] })).toMatchObject({ level: 1, mastered: 0 });
    const onlySpeech = soundHistory(Array(4).fill('speech'));
    expect(sound(onlySpeech)).toMatchObject({ level: 1, mastered: 6, total: 12, streak: 3 });
    expect(sound(soundHistory())).toMatchObject({ level: 2, unlocked: [1, 2], streak: 0 });
    expect(summarizeActivityLevels(soundHistory()).find((row) => row.activity === ACTIVITY).level).toBe(1);
  });

  test.each([
    { hintLevel: 1 }, { score: null, judgedBy: 'parent' }, { score: 55 },
    { status: 'no_response', score: 0 }, { status: 'inconclusive', score: 0 },
  ])('assistance and unclear evidence cannot supply the missing match %j', (changes) => {
    const history = soundHistory();
    Object.assign(history.attempts[0], changes);
    expect(sound(history)).toMatchObject({ level: 1, mastered: 11 });
  });

  test('a retry cannot erase a miss. Two out of three is below 70%, three out of four passes', () => {
    const history = soundHistory(['nature', 'nature', 'nature', 'nature']);
    const first = history.attempts[0];
    history.attempts.push({ ...first, at: first.at + 10 });
    Object.assign(first, miss);
    expect(sound({ ...history, sessions: history.sessions.slice(0, 3) }).mastered).toBe(5);
    expect(sound(history).mastered).toBe(6);
  });

  test('all targets mastered still needs three consecutive answers at a round boundary', () => {
    const history = soundHistory();
    const final = history.sessions[3];
    const later = history.attempts.slice(-6);
    history.sessions.push({ ...final, clientId: 'later', endedAt: 6000 });
    history.attempts.push(...later.map((a, i) => ({ ...a, sessionClientId: 'later', at: 5500 + i })));
    // Two matches are already available on every speech sound, but help interrupts the streak.
    history.sessions.splice(3, 0, { ...final, clientId: 'early', endedAt: 3900 });
    history.attempts.push(...later.map((a, i) => ({ ...a, sessionClientId: 'early', at: 3700 + i,
      ...(i === 5 ? { score: null } : {}) })));
    Object.assign(later[4], { score: null });
    expect(sound({ ...history, sessions: history.sessions.slice(0, -1) }))
      .toMatchObject({ level: 1, mastered: 12, streak: 1 });
    expect(sound(history).level).toBe(2);
  });

  test('ignores partial, focus, other child, stale level, short and low-evidence rounds', () => {
    for (const changes of [{ partial: true }, { practiced: 3 }, { childId: 'other' },
      { level: 2 }, { clientId: 'sound-focus-1' }]) {
      const history = soundHistory();
      Object.assign(history.sessions[0], changes);
      if (changes.clientId) history.attempts.slice(0, 6).forEach((a) => { a.sessionClientId = changes.clientId; });
      expect(sound(history).level).toBe(1);
    }
    const history = soundHistory(['speech']);
    expect(sound({ ...history, attempts: history.attempts.slice(0, 2) }).lastEvaluation).toBeNull();
  });

  test('two low rounds give easier practice without taking an earned level away', () => {
    const history = soundHistory([...cycle, 'speech', 'speech']);
    history.attempts.slice(24).forEach((a) => Object.assign(a, miss));
    expect(sound({ ...history, sessions: history.sessions.slice(0, 5) }).level).toBe(2);
    const result = sound(history);
    expect(result).toMatchObject({ level: 1, unlocked: [1, 2] });
    expect(result.changes.map((row) => row.reason)).toEqual(['unlocked', 'easier']);
  });

  test('the highest level is recorded once, with no fourth level', () => {
    const result = sound(soundHistory([...cycle, ...cycle, ...cycle]));
    expect(result).toMatchObject({ level: 3, unlocked: [1, 2, 3], mastered: 12 });
    expect(result.changes.map((row) => row.reason)).toEqual(['unlocked', 'unlocked', 'mastered']);
  });

  test('a restore is order independent and never double counts malformed or archived rounds', () => {
    const history = soundHistory();
    const archive = compactLevelRounds(history.sessions, history.attempts, history.childId);
    const bad = { ...archive[3], clientId: 'bad', answers: [null] };
    const replay = { ...history, levelArchive: [bad, ...archive.slice(0, 3)], sessions: [history.sessions[0]] };
    expect(sound(replay).level).toBe(1);
    expect(sound({ ...replay, sessions: history.sessions.slice(2).reverse(), attempts: history.attempts.slice().reverse() }))
      .toEqual(sound(history));
    expect(sound({ levelArchive: archive, childId: 'other' }).mastered).toBe(0);
  });

  test('past rounds retain their content band when a birthday adds a target', () => {
    const history = soundHistory();
    history.sessions.forEach((s) => { s.contentBand = 3; });
    history.attempts = history.attempts.filter((a) => a.promptId !== 'pa');
    expect(sound(history).level).toBe(2);
    expect(practiceIds(ACTIVITIES.SOUND_IMITATION, 2, 3)).not.toContain('pa-pa');
    expect(sound(history).pending).toContain('pa-pa');
  });

  test('missing targets get slots without duplicates or losing the chosen order on ties', () => {
    expect(includePending(['a', 'b', 'c', 'd'], 6, { a: 200, c: 0, d: 0 })).toEqual(['c', 'd', 'a', 'b']);
  });
});

describe('wordsToReview (FR-17)', () => {
  const S = (clientId, activity = ACTIVITY) => ({ clientId, activity });
  const A = (sessionClientId, promptId, status) => ({ sessionClientId, promptId, status, score: status === 'recognized' ? 90 : 0 });
  const ids = ['cat', 'dog', 'sun', 'egg'];
  test('missed words of recent rounds come back, newest first, at most two', () => {
    const sessions = [S('s2'), S('s1')];
    const attempts = [A('s1', 'egg', 'incorrect'), A('s2', 'cat', 'incorrect'), A('s2', 'cat', 'no_response'), A('s2', 'dog', 'incorrect'), A('s2', 'sun', 'recognized')];
    expect(wordsToReview(sessions, attempts, ACTIVITY, ids)).toEqual(['cat', 'dog']);
  });
  test('a word got right after misses, or right in a newer round, is not reviewed', () => {
    const sessions = [S('s2'), S('s1')];
    const attempts = [A('s1', 'cat', 'incorrect'), A('s2', 'cat', 'recognized'), A('s2', 'dog', 'incorrect'), A('s2', 'dog', 'recognized')];
    expect(wordsToReview(sessions, attempts, ACTIVITY, ids)).toEqual([]);
  });
  test('unclear answers and parent decisions neither erase a miss nor add one', () => {
    const sessions = [{ ...S('partial'), partial: true }, S('later'), S('first')];
    const attempts = [A('first', 'cat', 'incorrect'), A('later', 'sun', 'inconclusive'),
      { ...A('later', 'cat', 'recognized'), score: null }, A('partial', 'dog', 'incorrect')];
    expect(wordsToReview(sessions, attempts, ACTIVITY, ids)).toEqual(['cat']);
  });
  test('only this game and only words of the current level', () => {
    const sessions = [S('x', ACTIVITIES.COLOUR_MATCHING), S('s1')];
    const attempts = [A('x', 'cat', 'incorrect'), A('s1', 'ball', 'incorrect'), A('s1', 'sun', 'inconclusive')];
    expect(wordsToReview(sessions, attempts, ACTIVITY, ids)).toEqual([]);
    expect(wordsToReview(undefined, undefined, ACTIVITY, ids)).toEqual([]);
  });
});
