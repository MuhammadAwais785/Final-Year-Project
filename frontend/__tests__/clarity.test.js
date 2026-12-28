import { clarityLevel, heardView, wordClarity } from '../src/modules/m03_games/clarity';
import { applyResult, createRound } from '../src/modules/m03_games/round';

describe('clarityLevel', () => {
  test.each([[100, 3], [85, 3], [84, 2], [60, 2], [59, 1], [1, 1], [0, 0], [undefined, 0], [-5, 0]])('score %s -> %s', (score, level) => {
    expect(clarityLevel(score)).toBe(level);
  });
});

describe('heardView', () => {
  test('shows recognised and incorrect answers with text', () => {
    expect(heardView({ status: 'recognized', heard: ' apple ', score: 90 })).toEqual({ heard: 'apple', level: 3 });
    expect(heardView({ status: 'incorrect', heard: 'x', score: 30 })).toEqual({ heard: 'x', level: 1 });
  });
  test('shows at most three words of what was heard', () => {
    expect(heardView({ status: 'incorrect', heard: 'a b c d e', score: 10 }).heard).toBe('a b c');
  });
  test('hides silence, unclear audio and empty text', () => {
    expect(heardView({ status: 'no_response', heard: null, score: 0 })).toBeNull();
    expect(heardView({ status: 'inconclusive', heard: 'x', score: 20 })).toBeNull();
    expect(heardView({ status: 'recognized', heard: '  ', score: 90 })).toBeNull();
    expect(heardView(null)).toBeNull();
  });
});

describe('wordClarity', () => {
  test('unscored speech and parent help add no meter, while a genuine zero is visible', () => {
    const promptIds = ['a', 'b', 'c', 'd'];
    const attemptLog = [
      { promptId: 'a', status: 'inconclusive', score: 0 },
      { promptId: 'b', status: 'no_response', score: 0 },
      { promptId: 'c', status: 'recognized', judgedBy: 'parent', score: 90 },
      { promptId: 'd', status: 'incorrect', score: 0 },
    ];
    expect(wordClarity({ promptIds, attemptLog })).toEqual([{ promptId: 'd', level: 0 }]);
  });

  test('uses the best score per prompt, in round order', () => {
    let s = createRound(['cat', 'dog']);
    s = applyResult(s, { status: 'incorrect', score: 30 }, 1).state;
    s = applyResult(s, { status: 'recognized', score: 90 }, 2).state;
    s = applyResult(s, { status: 'recognized', score: 70 }, 3).state;
    expect(wordClarity(s)).toEqual([{ promptId: 'cat', level: 3, improved: true }, { promptId: 'dog', level: 2 }]);
  });
  test('skips prompts never tried', () => {
    expect(wordClarity(createRound(['cat']))).toEqual([]);
  });
});
