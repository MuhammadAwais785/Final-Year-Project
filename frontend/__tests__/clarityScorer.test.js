/**
 * M04 — Speech AI tests
 *
 * Tests for ClarityScorer (pure logic, no native modules needed).
 */

import { imitationPassThreshold, scoreClarity, scoreImitation } from '../src/modules/m04_speech_ai/ClarityScorer';
import { IMITATION, LEVELS, SPEECH } from '../src/utils/constants';

test('aliases share one best score and respect the round threshold', () => {
  expect(scoreClarity('I see apple', ['apples', 'apple'])).toEqual({ score: 100, label: 'perfect' });
  expect(scoreClarity('aple', ['pear', 'apple'], 70)).toEqual({ score: 60, label: 'try_again' });
  expect(scoreClarity('کی تاب', ['book', 'کتاب'])).toEqual({ score: 100, label: 'perfect' });
  expect(scoreClarity('bannanx', 'banana').score).toBe(0);
  expect(scoreClarity('bananna', 'banana').score).toBe(60);
});
describe('scoreClarity', () => {
  test('exact match → 100', () => {
    expect(scoreClarity('apple', 'apple').score).toBe(100);
  });

  test('exact match after normalise (mixed case) → 100', () => {
    expect(scoreClarity('Apple', 'apple').score).toBe(100);
  });

  test('word inside transcript → 100', () => {
    expect(scoreClarity('I see apple', 'apple').score).toBe(100);
  });

  test('starts-with match → 85', () => {
    expect(scoreClarity('apples', 'apple').score).toBe(85);
  });

  test('one-letter slip on a long word still passes', () => {
    expect(scoreClarity('aple', 'apple').score).toBeGreaterThanOrEqual(SPEECH.SCORE_PASS);
  });

  test('no match → 0', () => {
    expect(scoreClarity('xyz', 'apple').score).toBe(0);
  });

  test('empty transcript → no_match', () => {
    expect(scoreClarity('', 'apple').label).toBe('no_match');
  });

  test('empty expected → no_match', () => {
    expect(scoreClarity('apple', '').label).toBe('no_match');
  });

  test('label perfect on exact', () => {
    expect(scoreClarity('ball', 'ball').label).toBe('perfect');
  });

  test('label good on a passing close match', () => {
    expect(scoreClarity('aple', 'apple').label).toBe('good');
  });
});

describe('scoreClarity strictness', () => {
  test('a single letter does not pass for a short word', () => {
    expect(scoreClarity('c', 'cat').score).toBeLessThan(SPEECH.SCORE_PASS);
  });

  test('a different short word does not pass', () => {
    expect(scoreClarity('bat', 'cat').score).toBeLessThan(SPEECH.SCORE_PASS);
  });

  test('a single letter does not pass for a long word', () => {
    expect(scoreClarity('a', 'banana').score).toBeLessThan(SPEECH.SCORE_PASS);
  });

  test('a short word needs an exact match', () => {
    expect(scoreClarity('bll', 'ball').score).toBeLessThan(SPEECH.SCORE_PASS);
  });

  test('a partial match one letter short of a long word passes', () => {
    expect(scoreClarity('appl', 'apple').score).toBeGreaterThanOrEqual(SPEECH.SCORE_PASS);
  });
});

describe('scoreClarity in Urdu', () => {
  test('exact word passes', () => {
    expect(scoreClarity('سیب', 'سیب').score).toBe(100);
  });

  test('a single letter does not pass', () => {
    expect(scoreClarity('س', 'سیب').score).toBeLessThan(SPEECH.SCORE_PASS);
  });

  test('a different short word does not pass', () => {
    expect(scoreClarity('سب', 'سیب').score).toBeLessThan(SPEECH.SCORE_PASS);
  });

  test('exact word inside a sentence → 100', () => {
    expect(scoreClarity('یہ سیب ہے', 'سیب').score).toBe(100);
  });
});

describe('wrong words never pass', () => {
  test.each([
    ['ca', 'cat'], ['at', 'cat'], ['all', 'ball'], ['catapult', 'cat'],
    ['applesauce', 'apple'], ['pineapple', 'apple'], ['سی', 'سیب'], ['بل', 'بلی'],
  ])('%s for %s fails', (heard, target) => {
    expect(scoreClarity(heard, target).score).toBeLessThan(60);
  });

  test('a plural of a short word still passes', () => {
    expect(scoreClarity('dogs', 'dog').score).toBe(85);
  });

  test('Arabic letter forms from the recogniser match Urdu words', () => {
    expect(scoreClarity('\u0628\u0644\u064A', 'بلی').score).toBe(100);
    expect(scoreClarity('\u0643\u062A\u0627', 'کتا').score).toBe(100);
  });
});

describe('scoreImitation (Sound Imitation BR-16)', () => {
  test('uses level-based thresholds from IMITATION constants', () => {
    expect(imitationPassThreshold(LEVELS[0])).toBe(IMITATION.PHONEME_PASS);
    expect(imitationPassThreshold(LEVELS[1])).toBe(IMITATION.SYLLABLE_PASS);
    expect(imitationPassThreshold(LEVELS[2])).toBe(IMITATION.WORD_PASS);
  });

  test('level 1 passes exact phoneme and stretched/shortened vowel sounds', () => {
    expect(scoreImitation('aa', ['aa', 'ah'], 1)).toEqual({ score: 100, label: 'perfect' });
    const stretched = scoreImitation('aaa', ['aa', 'ah'], 1);
    expect(stretched.score).toBeGreaterThanOrEqual(IMITATION.PHONEME_PASS);
    expect(['good', 'perfect']).toContain(stretched.label); // same sound key = 100
    expect(scoreImitation('آ', ['آ', 'آہ'], 1).score).toBe(100);
  });

  test('level 1 rejects unrelated consonants so ma, ba, and pa stay distinct', () => {
    expect(scoreImitation('ba', ['ma'], 1)).toEqual({ score: 0, label: 'no_match' });
    expect(scoreImitation('na', ['ma'], 1)).toEqual({ score: 0, label: 'no_match' }); // p and b share a sound key (BR-16)
  });

  test('level 2 handles hyphenated syllables and Urdu syllables', () => {
    expect(scoreImitation('baba', ['ba-ba', 'ba ba', 'baba'], 2)).toEqual({ score: 100, label: 'perfect' });
    expect(scoreImitation('بابا', ['بابا', 'با با'], 2).score).toBe(100);
    expect(scoreImitation('mama', ['ba-ba', 'baba'], 2).score).toBe(0);
  });

  test('level 3 enforces strict word threshold (60)', () => {
    expect(scoreImitation('cat', ['cat'], 3)).toEqual({ score: 100, label: 'perfect' });
    expect(scoreImitation('bat', ['cat'], 3).score).toBeLessThan(IMITATION.WORD_PASS);
  });
});


describe('Urdu normalisation (BR-3)', () => {
  test('final ہ equals final ا: کیلہ vs کیلا', () => {
    expect(scoreClarity('کیلہ', 'کیلا').score).toBe(100);
  });
  test('diacritics and shadd ignored: بلّی vs بلی', () => {
    expect(scoreClarity('بلّی', 'بلی').score).toBe(100);
    expect(scoreClarity('بِلی', 'بلی').score).toBe(100);
  });
  test('full stop and trailing ہے are ignored', () => {
    expect(scoreClarity('سیب۔', 'سیب').score).toBe(100);
    expect(scoreClarity('کیلہ ہے۔', 'کیلا').score).toBe(100);
  });
  test('ي ى ك variants match ی ک', () => {
    expect(scoreClarity('سيب', 'سیب').score).toBe(100);
    expect(scoreClarity('كتا', 'کتا').score).toBe(100);
  });
  test('a different word still scores 0', () => {
    expect(scoreClarity('کیلہ', 'سیب').score).toBe(0);
  });
});

describe('Urdu folding: ۀ and alef variants', () => {
  test('ۀ folds to ہ (so a word ending in ۀ matches its ہ spelling)', () => {
    expect(scoreClarity('کیلۀ', 'کیلہ').score).toBe(100);
    expect(scoreClarity('کیلۀ', 'کیلا').score).toBe(100);
  });

  test.each([
    ['أ', 'أسد'],
    ['إ', 'إسد'],
    ['ٱ', 'ٱسد'],
  ])('alef variant %s folds to ا', (_name, heard) => {
    expect(scoreClarity(heard, 'اسد').score).toBe(100);
  });
});

describe('Urdu phonetic matching (device transcripts)', () => {
  test.each(['حرہا', 'حرہ', 'ہرہا', 'ہرہا ہے'])('ہرا heard as %s passes', (heard) => {
    expect(scoreClarity(heard, 'ہرا').score).toBeGreaterThanOrEqual(60);
  });
  test('لالل passes for لال', () => {
    expect(scoreClarity('لالل', 'لال').score).toBeGreaterThanOrEqual(60);
  });
  test('a different word still fails', () => {
    expect(scoreClarity('نیلا', 'ہرا').score).toBe(0);
  });
  test('English targets ignore the Urdu key', () => {
    expect(scoreClarity('hhat', 'hat').score).toBe(0);
  });
  test('imitation uses the same key', () => {
    expect(scoreImitation('ہرہا', ['ہرا'], 3).score).toBeGreaterThanOrEqual(60);
  });
});
