/**
 * M06 — Difficulty: nextDifficulty tests (Task 12, BR-14)
 */

const { nextDifficulty, sessionsToHistory } = require('../src/modules/m06_difficulty/nextDifficulty');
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
