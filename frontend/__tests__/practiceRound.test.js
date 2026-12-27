import { createPracticeRound } from '../src/modules/m03_games/practiceRound';

const random = () => 0.999;

test('a replay uses the earned level and limits review to the selected pool', () => {
  const pool = Object.freeze(['a', 'b', 'c', 'd', 'e', 'f']);
  const content = { itemIds: jest.fn(() => pool) };
  const orderPrompts = jest.fn((ids) => ids);
  const plan = { level: 2, priority: { a: 0, b: 1 }, review: ['outside', 'e'] };
  const round = createPracticeRound({
    content, level: 1, age: 4, plan, roundSize: 4, orderPrompts, avoid: 'a', random,
  });
  expect(content.itemIds).toHaveBeenCalledWith(2, 4);
  expect(orderPrompts).toHaveBeenCalledWith(expect.any(Array), 4, 2);
  expect(round.promptIds).toEqual(['b', 'a', 'c', 'e']);
  expect(round.results).toEqual([]);
});

test('baseline is prioritised once and a short practice list is never mutated', () => {
  const itemIds = Object.freeze(['a', 'b', 'c', 'd']);
  const options = { itemIds, reviewIds: ['d', 'outside'], roundSize: 2, random };
  expect(createPracticeRound(options).promptIds).toEqual(['d', 'a']);
  expect(createPracticeRound({ ...options, avoid: 'a' }).promptIds).toEqual(['b', 'a']);
  expect(createPracticeRound({ ...options, itemIds: [] }).finished).toBe(true);
});
