import { GAME } from '../../utils/constants';
import { colourItem, colourItemIds, orderColours } from './colourContent';
import { practiceAge } from '../../../../backend/src/shared/practiceCatalog';
import { pickPrompts } from './round';

const contrasts = {
  light_blue: 'dark_blue', dark_blue: 'light_blue',
  light_green: 'dark_green', dark_green: 'light_green',
  light_pink: 'pink', dark_purple: 'purple',
};

function choicesFor(target, pool, count, random) {
  const alternatives = pool.filter((id) => id !== target);
  const contrast = contrasts[target];
  const others = pickPrompts(alternatives, count - 1, random);
  if (contrast && alternatives.includes(contrast) && !others.includes(contrast)) others[0] = contrast;
  return pickPrompts([target, ...others], count, random);
}

// Shuffle once per round so retries and camera cues cannot move a choice.
// Tap results never enter the speech attempt log.
export function createMatchRound({ level = 1, age, size = GAME.ROUND_SIZE, previous, random = Math.random }) {
  const pool = colourItemIds(level, age);
  const count = Math.min(4, level + (practiceAge(age) >= 5 ? 2 : 1));
  const targets = pickPrompts(pool, size, random, previous,
    (ids, remaining) => orderColours(ids, remaining, level));
  return {
    turns: targets.map((target) => ({ target, choices: choicesFor(target, pool, count, random) })),
    index: 0, misses: [], earned: 0, firstTry: 0, stars: 0,
  };
}

export function chooseColour(state, selected) {
  const turn = state.turns[state.index];
  if (!turn || state.earned || state.misses.includes(selected) || !turn.choices.includes(selected)) return state;
  if (selected !== turn.target) return { ...state, misses: [...state.misses, selected] };
  const earned = state.misses.length >= GAME.HINT_AFTER_FAILS ? GAME.STARS_WITH_HINT : GAME.STARS_CORRECT;
  return { ...state, earned, stars: state.stars + earned, firstTry: state.firstTry + Number(!state.misses.length) };
}

export function advanceMatch(state) {
  if (!state.earned) return state;
  return { ...state, index: state.index + 1, earned: 0, misses: [] };
}

export function matchPrompt(state, language, text) {
  const turn = state.turns[state.index];
  if (!turn) return null;
  if (state.earned) return text.matched;
  if (state.misses.length >= GAME.HINT_AFTER_FAILS) return text.showHint;
  if (state.misses.length) return text.tryAnother;
  return text.find(colourItem(turn.target)[language].word);
}
