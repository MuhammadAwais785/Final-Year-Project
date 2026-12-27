import { colourItem, colourItemIds } from '../src/modules/m03_games/colourContent';
import { advanceMatch, chooseColour, createMatchRound, matchPrompt } from '../src/modules/m03_games/colourMatchRound';
import { MATCH_TEXT } from '../src/modules/m03_games/colourText';

const random = () => 0.999;

test.each([[1, 3, 2], [1, 6, 3], [2, 4, 3], [2, 5, 4], [3, 4, 4], [3, 7, 4]])(
  'level %i and age %i give distinct age-appropriate choices with one match', (level, age, count) => {
    const { turns } = createMatchRound({ level, age, random });
    const pool = colourItemIds(level, age);
    expect(new Set(turns.map((t) => t.target)).size).toBe(6);
    expect(colourItem(turns[0].target).level).toBe(level);
    for (const { choices, target } of turns) {
      expect(choices).toHaveLength(count);
      expect(new Set(choices).size).toBe(count);
      expect(choices).toContain(target);
      expect(choices.every((id) => pool.includes(id))).toBe(true);
    }
  });

test('a higher level compares shades, keeps positions stable and awards once after a hint', () => {
  const initial = createMatchRound({ level: 3, age: 4, random });
  const { target, choices } = initial.turns[0];
  expect(target).toBe('light_blue');
  expect(choices).toContain('dark_blue');
  const [one, two] = choices.filter((id) => id !== target);
  expect(chooseColour(initial, 'unknown')).toBe(initial);
  expect(advanceMatch(initial)).toBe(initial);
  const retry = chooseColour(initial, one);
  expect(chooseColour(retry, one)).toBe(retry);
  const hint = chooseColour(retry, two);
  expect(hint.turns[0].choices).toBe(choices);
  expect(matchPrompt(hint, 'ur', MATCH_TEXT.ur)).toBe(MATCH_TEXT.ur.showHint);
  const matched = chooseColour(hint, target);
  expect(matched).toMatchObject({ earned: 1, firstTry: 0, stars: 1 });
  expect(chooseColour(matched, target)).toBe(matched);
  const next = advanceMatch(matched);
  expect(next).toMatchObject({ earned: 0, misses: [], index: 1 });
  expect(chooseColour(next, next.turns[1].target)).toMatchObject({ firstTry: 1, stars: 3 });
});

test('the next round avoids the last colour and the first level starts with four familiar colours', () => {
  const { turns } = createMatchRound({ level: 1, age: 3, previous: 'red', random });
  expect(turns[0].target).not.toBe('red');
  expect(new Set(turns.slice(0, 4).map((turn) => turn.target))).toEqual(new Set(['red', 'blue', 'green', 'yellow']));
});
