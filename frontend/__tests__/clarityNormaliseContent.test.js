import { phoneticKey, scoreClarity, scoreImitation } from '../src/modules/m04_speech_ai/ClarityScorer';
import { OBJECT_NAMING } from '../src/modules/m03_games/objectNamingContent';
import { COLOUR_MATCHING } from '../src/modules/m03_games/colourContent';
import { SOUND_IMITATION } from '../src/modules/m03_games/soundContent';

// Urdu folding must keep every content word matching itself and never merge two items.
const games = [OBJECT_NAMING, COLOUR_MATCHING, SOUND_IMITATION];
const answers = (game) => game.items.flatMap((item) =>
  ['en', 'ur'].flatMap((lang) => item[lang].accepted.map((word) => ({ id: item.id, word, level: item.level }))));

// Key of a content word as the scorer sees it: a word equal to itself must also match by key.
const scoreClarityKey = (word) => word.replace(/[\u064B-\u065F\u0670]/g, '').replace(/\u06C1$/, '\u0627');

describe('normalisation keeps content words intact', () => {
  test.each(games.flatMap(answers).map((a) => [a.id, a.word, a.level]))('%s: %s matches itself', (id, word, level) => {
    expect(scoreClarity(word, word).score).toBe(100);
    expect(scoreImitation(word, [word], level).score).toBe(100);
  });

  test.each(games.map((g) => [g.version, g]))('no word of one item is a perfect match for another item (%s)', (_v, game) => {
    const all = answers(game);
    for (const a of all) {
      for (const b of all) {
        // Single-word answers only: "ba ba" containing "ba" is the multi-word rule, not folding.
        const single = !/\s/.test(a.word) && !/\s/.test(b.word);
        if (single && a.id !== b.id && scoreClarity(a.word, b.word).score === 100) throw new Error(`${a.word} (${a.id}) = ${b.word} (${b.id})`);
      }
    }
  });

  test.each(games.map((g) => [g.version, g]))('no two different items share a phonetic key (%s)', (_v, game) => {
    const seen = {};
    for (const item of game.items) {
      for (const word of item.ur.accepted) {
        const key = phoneticKey(scoreClarityKey(word));
        if (seen[key] && seen[key] !== item.id) throw new Error(`${word} (${item.id}) collides with ${seen[key]}`);
        seen[key] = item.id;
      }
    }
  });

  test('Whisper spellings fold to the content word', () => {
    expect(scoreClarity('کیلہ ہے۔', 'کیلا').score).toBe(100);
    expect(scoreClarity('سیب۔', 'سیب').score).toBe(100);
    expect(scoreClarity('ہے', 'ہے').score).toBe(100);
    expect(scoreClarity('Apple.', 'apple').score).toBe(100);
  });
});

describe('Urdu Roman spellings', () => {
  test.each(games.map((g) => [g.version, g]))('every Urdu item has a roman list (%s)', (_v, game) => {
    for (const item of game.items) {
      expect(item.ur.roman.length).toBeGreaterThan(0);
      // Picture aliases and shades include phrases such as "pani ki botal" and "gehra laal".
      const pattern = game !== SOUND_IMITATION ? /^[a-z]+(?: [a-z]+){0,2}$/
        : item.mode === 'nature' && item.level > 1 ? /^[a-z]+ [a-z]+$/ : /^[a-z]+$/;
      for (const spelling of item.ur.roman) {
        expect(spelling).toMatch(pattern);
        expect(scoreClarity(spelling, spelling).score).toBe(100);
      }
    }
  });

  test.each(games.map((g) => [g.version, g]))('no roman word belongs to two items (%s)', (_v, game) => {
    const owner = {};
    for (const item of game.items) {
      for (const r of item.ur.roman) {
        expect(owner[r] === undefined || owner[r] === item.id).toBe(true);
        owner[r] = item.id;
      }
    }
  });
});
