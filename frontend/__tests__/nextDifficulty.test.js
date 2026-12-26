/**
 * M06 — Difficulty: nextDifficulty tests (Task 12, BR-14)
 */

const { nextDifficulty, sessionsToHistory, wordsToReview } = require('../src/modules/m06_difficulty/nextDifficulty');
const { ACTIVITIES, DIFFICULTY, LEVELS } = require('../src/utils/constants');

const [L1, L2, L3] = LEVELS;
const ACTIVITY = ACTIVITIES.OBJECT_NAMING;

describe('nextDifficulty', () => {
  test('returns the first level with no history', () => {
    const { level, unlocked } = nextDifficulty('child1', ACTIVITY, []);
    expect(level).toBe(L1);
    expect(unlocked).toContain(L1);
  });

  test('promotes to level 2 after 3 correct in a row at level 1', () => {
    const history = [
      { level: L1, correct: true },
      { level: L1, correct: true },
      { level: L1, correct: true },
    ];
    const { level, unlocked } = nextDifficulty('child1', ACTIVITY, history);
    expect(level).toBe(L2);
    expect(unlocked).toContain(L2);
  });

  test('does not promote if streak broken', () => {
    const history = [
      { level: L1, correct: true },
      { level: L1, correct: false },
      { level: L1, correct: true },
      { level: L1, correct: true },
    ];
    const { level } = nextDifficulty('child1', ACTIVITY, history);
    expect(level).toBe(L1);
  });

  test('does not promote beyond the last level', () => {
    const history = [
      { level: L3, correct: true },
      { level: L3, correct: true },
      { level: L3, correct: true },
    ];
    const { level, unlocked } = nextDifficulty('child1', ACTIVITY, history);
    expect(level).toBe(L3);
    expect(unlocked).not.toContain(undefined);
  });

  test('unlocked grows as child progresses', () => {
    const history = [
      { level: L1, correct: true },
      { level: L1, correct: true },
      { level: L1, correct: true },
      { level: L2, correct: true },
      { level: L2, correct: true },
      { level: L2, correct: true },
    ];
    const { level, unlocked } = nextDifficulty('child1', ACTIVITY, history);
    expect(level).toBe(L3);
    expect(unlocked).toEqual(expect.arrayContaining([L1, L2, L3]));
  });

  test('levels are numbers', () => {
    const { level } = nextDifficulty('child1', ACTIVITIES.COLOUR_MATCHING, []);
    expect(typeof level).toBe('number');
  });
  test('never locks a level again after playing an easier one', () => {
    const history = [
      { level: L1, correct: true },
      { level: L1, correct: true },
      { level: L1, correct: true },
      { level: L2, correct: false },
      { level: L1, correct: true },
    ];
    const { level, unlocked } = nextDifficulty('child1', ACTIVITY, history);
    expect(level).toBe(L1);
    expect(unlocked).toEqual([L1, L2]);
  });

  test('a streak at a lower level does not count towards the current level', () => {
    const history = [
      { level: L1, correct: true },
      { level: L1, correct: true },
      { level: L2, correct: true },
    ];
    expect(nextDifficulty('child1', ACTIVITY, history).level).toBe(L2);
  });
});

describe('sessionsToHistory', () => {
  const makeSession = (overrides = {}) => ({
    activity: ACTIVITY,
    level: L1,
    practiced: 10,
    correct: 8,
    partial: false,
    ...overrides,
  });

  test('reverses newest-first sessions from getSessions() into oldest-first history', () => {
    // Newest session is at index 0 (L2), oldest at index 2 (L1)
    const newestFirst = [
      makeSession({ level: L2, correct: 9, practiced: 10 }),
      makeSession({ level: L1, correct: 8, practiced: 10 }),
      makeSession({ level: L1, correct: 4, practiced: 10 }),
    ];
    const history = sessionsToHistory(newestFirst, ACTIVITY);
    expect(history).toEqual([
      { level: L1, correct: false },
      { level: L1, correct: true },
      { level: L2, correct: true },
    ]);
    // Input array is not mutated
    expect(newestFirst[0].level).toBe(L2);
  });

  test('skips partial rounds without breaking the streak', () => {
    const newestFirst = [
      makeSession({ level: L1, correct: 10, practiced: 10 }),
      makeSession({ level: L1, correct: 1, practiced: 5, partial: true }),
      makeSession({ level: L1, correct: 9, practiced: 10 }),
      makeSession({ level: L1, correct: 8, practiced: 10 }),
    ];
    const history = sessionsToHistory(newestFirst, ACTIVITY);
    expect(history).toHaveLength(3);
    expect(nextDifficulty('child1', ACTIVITY, history).level).toBe(L2);
  });

  test('skips rounds with practiced === 0 instead of dividing by zero', () => {
    const newestFirst = [
      makeSession({ level: L1, correct: 0, practiced: 0 }),
      makeSession({ level: L1, correct: 8, practiced: 10 }),
    ];
    const history = sessionsToHistory(newestFirst, ACTIVITY);
    expect(history).toEqual([{ level: L1, correct: true }]);
  });

  test('uses DIFFICULTY.ROUND_PASS_RATIO boundary accurately', () => {
    const newestFirst = [
      makeSession({ correct: 6, practiced: 10 }), // 0.6 < 0.7
      makeSession({ correct: 7, practiced: 10 }), // 0.7 >= 0.7
    ];
    expect(DIFFICULTY.ROUND_PASS_RATIO).toBe(0.7);
    expect(sessionsToHistory(newestFirst, ACTIVITY)).toEqual([
      { level: L1, correct: true },
      { level: L1, correct: false },
    ]);
  });

  test('filters by activity when provided and defaults missing level to L1', () => {
    const newestFirst = [
      makeSession({ activity: ACTIVITIES.COLOUR_MATCHING, level: L2 }),
      makeSession({ activity: ACTIVITY, level: undefined }),
    ];
    expect(sessionsToHistory(newestFirst, ACTIVITY)).toEqual([
      { level: L1, correct: true },
    ]);
  });
});

describe('a step down after failed rounds (FR-17)', () => {
  const fail = (level) => ({ level, correct: false });
  const pass = (level) => ({ level, correct: true });
  test('two failed rounds in a row at level 2 go back to level 1, which stays unlocked above', () => {
    const { level, unlocked } = nextDifficulty('c', ACTIVITY, [pass(L1), pass(L1), pass(L1), fail(L2), fail(L2)]);
    expect(level).toBe(L1);
    expect(unlocked).toEqual([L1, L2]);
  });
  test('one failed round is not enough, and a pass in between resets the count', () => {
    expect(nextDifficulty('c', ACTIVITY, [pass(L1), pass(L1), pass(L1), fail(L2)]).level).toBe(L2);
    expect(nextDifficulty('c', ACTIVITY, [pass(L1), pass(L1), pass(L1), fail(L2), pass(L2), fail(L2)]).level).toBe(L2);
  });
  test('level 1 never goes lower, and level 3 steps down to 2', () => {
    expect(nextDifficulty('c', ACTIVITY, [fail(L1), fail(L1), fail(L1)]).level).toBe(L1);
    expect(nextDifficulty('c', ACTIVITY, [fail(L3), fail(L3)]).level).toBe(L2);
  });
  test('after a step down, one failed round at the lower level keeps it there', () => {
    expect(nextDifficulty('c', ACTIVITY, [fail(L2), fail(L2), fail(L1)]).level).toBe(L1);
  });
  test('the step-down count is a constant', () => expect(DIFFICULTY.DEMOTE_AFTER_FAILED).toBe(2));
});

describe('wordsToReview (FR-17)', () => {
  const S = (clientId, activity = ACTIVITY) => ({ clientId, activity });
  const A = (sessionClientId, promptId, status) => ({ sessionClientId, promptId, status });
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
  test('only this game and only words of the current level', () => {
    const sessions = [S('x', ACTIVITIES.COLOUR_MATCHING), S('s1')];
    const attempts = [A('x', 'cat', 'incorrect'), A('s1', 'ball', 'incorrect'), A('s1', 'sun', 'inconclusive')];
    expect(wordsToReview(sessions, attempts, ACTIVITY, ids)).toEqual(['sun']);
    expect(wordsToReview(undefined, undefined, ACTIVITY, ids)).toEqual([]);
  });
});
