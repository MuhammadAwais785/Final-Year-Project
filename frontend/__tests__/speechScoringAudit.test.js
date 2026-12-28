// Audit fixes for speech scoring (BR-3, BR-16, BR-22): fillers, look-alike words and hallucinations must not pass.
import { phoneticKey, scoreClarity, scoreImitation, soundKey } from '../src/modules/m04_speech_ai/ClarityScorer';
import { cleanTranscript, isHallucination } from '../src/modules/m04_speech_ai/transcript';
import { heardView } from '../src/modules/m03_games/clarity';
import { OBJECT_NAMING } from '../src/modules/m03_games/objectNamingContent';
import { SOUND_IMITATION, soundItem } from '../src/modules/m03_games/soundContent';
import { BLOW_TEXT } from '../src/modules/m03_games/blowText';

import { IMITATION } from '../src/modules/m04_speech_ai/speechPolicy';

const L1_PASS = IMITATION.PHONEME_PASS;
const L2_PASS = IMITATION.SYLLABLE_PASS;
const fails = (heard, targets, level) => scoreImitation(heard, targets, level).score < (level === 1 ? L1_PASS : L2_PASS);
const passes = (heard, targets, level) => !fails(heard, targets, level);

describe('level 1 fillers and hallucinations do not pass', () => {
  test.each([
    ['ma', ['ma', 'maa'], ['Hmm', 'Mm', 'ہم']],
    ['ee', ['ee'], ['I', 'Hey', 'Yeah', 'Eh']],
    ['oo', ['oo', 'ooh'], ['Uh', 'Huh', 'Wow', 'O']],
    ['aa', ['aa', 'ah'], ['A', 'Ha', 'آپ', 'Aha']],
  ])('%s is not matched by %j', (_id, targets, heards) => {
    for (const h of heards) expect(fails(h, targets, 1)).toBe(true);
  });

  test('Urdu fillers fail too', () => {
    expect(fails('ہم', ['ما'], 1)).toBe(true);
    expect(fails('آپ', ['آ', 'آہ'], 1)).toBe(true);
    expect(fails('ہا', ['آ'], 1)).toBe(true);
  });

  test('real device spellings still pass', () => {
    expect(passes('آو', ['او'], 1)).toBe(true);
    expect(passes('ہو', ['او'], 1)).toBe(true);
    expect(passes('آہ', ['آ'], 1)).toBe(true);
    expect(passes('مہ', ['ما'], 1)).toBe(true);
    expect(passes('Oh.', ['oo'], 1)).toBe(true);
    expect(passes('Ma.', ['ma'], 1)).toBe(true);
    expect(passes('Maa', ['ma'], 1)).toBe(true);
  });

  test('a consonant+vowel target needs its consonant first', () => {
    expect(fails('am', ['ma'], 1)).toBe(true);
    expect(fails('Mat', ['ma'], 1)).toBe(true); // no "+1 letter" rule below level 3
    expect(fails('Bad', ['ba'], 1)).toBe(true);
  });
});

describe('p and b are different sounds (BR-16)', () => {
  test('keys differ', () => {
    expect(soundKey('pa')).not.toBe(soundKey('ba'));
    expect(soundKey('پا')).not.toBe(soundKey('با'));
  });
  test('pa vs ba and pa-pa vs ba-ba do not cross-pass', () => {
    expect(fails('Ba', ['pa'], 1)).toBe(true);
    expect(fails('Pa', ['ba'], 1)).toBe(true);
    expect(fails('Papa', ['ba-ba', 'ba ba', 'baba'], 2)).toBe(true);
    expect(fails('Baba', ['pa-pa', 'papa'], 2)).toBe(true);
    expect(fails('باہ', ['پا'], 1)).toBe(true); // known device case that now fails by design
    expect(passes('Papa', ['pa-pa', 'papa'], 2)).toBe(true);
  });
});

describe('level 2 needs the syllable twice', () => {
  test.each([['ma-ma', 'maa'], ['ba-ba', 'baa'], ['da-da', 'Dad'], ['da-da', 'Daddy'], ['pa-pa', 'pa'], ['ta-ta', 'ta'], ['na-na', 'naa']])('%s is not matched by %s', (target, heard) => {
    expect(fails(heard, [target, target.replace('-', ' '), target.replace('-', '')], 2)).toBe(true);
  });
  test('said twice passes, in any spelling', () => {
    expect(passes('Mama.', ['ma-ma', 'ma ma', 'mama'], 2)).toBe(true);
    expect(passes('da da', ['da-da', 'dada'], 2)).toBe(true);
    expect(passes('بابا', ['بابا', 'با با'], 2)).toBe(true);
    expect(passes('ba ba ba', ['ba-ba', 'baba'], 2)).toBe(true);
  });
  test('one slip after the first syllable no longer passes (no edit distance)', () => {
    expect(fails('bada', ['ba-ba', 'baba'], 2)).toBe(true);
  });
});

describe('different words never pass (BR-3)', () => {
  test.each([
    ['کتاب', 'کتا'], ['peela', 'neela'], ['neela', 'peela'], ['mouse', 'house'], ['crown', 'brown'], ['while', 'white'],
  ])('%s is not %s', (heard, target) => {
    expect(scoreClarity(heard, target).score).toBeLessThan(60);
  });
  test('a 2-letter typo scores below 60', () => {
    expect(scoreClarity('potato', 'tomato').score).toBeLessThan(60);
    expect(scoreClarity('bonana', 'banana').score).toBeLessThan(60);
    expect(scoreClarity('bonono', 'banana').score).toBeLessThan(60);
  });
  test('honest slips still pass', () => {
    expect(scoreClarity('aple', 'apple').score).toBe(60);
    expect(scoreClarity('bananna', 'banana').score).toBe(60);
  });
  test('Urdu keeps its real plural endings', () => {
    expect(scoreClarity('کتے', 'کتا').score).toBe(0); // ا→ے is a different spelling, not an ending
    expect(scoreClarity('کتے', 'کت').score).toBe(85);
    expect(scoreClarity('کتوں', 'کت').score).toBe(85);
  });
});

describe('Urdu aspiration ھ is kept in the phonetic key (L1)', () => {
  test.each([['پل', 'پھل'], ['گر', 'گھر'], ['بورا', 'بھورا']])('a lost ھ is forgiven one way only: %s for %s', (plain, aspirated) => {
    expect(phoneticKey(plain)).not.toBe(phoneticKey(aspirated));
    expect(scoreClarity(plain, aspirated).score).toBe(70); // Whisper drops ھ even for adults
    expect(scoreClarity(aspirated, plain).score).toBeLessThan(60);
  });
  test('a lost ھ does not excuse another wrong sound', () => {
    expect(scoreClarity('کر', 'گھر').score).toBeLessThan(60);
    expect(scoreClarity('بل', 'پھل').score).toBeLessThan(60);
  });
  test.each(['حرہا', 'ہرہا', 'حرہ'])('ہرا heard as %s still passes', (heard) => {
    expect(scoreClarity(heard, 'ہرا').score).toBeGreaterThanOrEqual(60);
  });
});

describe('content spellings (L5)', () => {
  test('ball in Urdu accepts بال at level 3 as in object naming', () => {
    expect(soundItem('word_ball').ur.accepted).toContain('بال');
    expect(scoreImitation('بال', soundItem('word_ball').ur.accepted, 3).score).toBe(100);
  });
  test('missing Roman spellings are accepted', () => {
    const roman = (id) => OBJECT_NAMING.items.find((i) => i.id === id).ur.roman;
    expect(roman('banana')).toEqual(expect.arrayContaining(['kaila', 'kayla']));
    expect(roman('mango')).toContain('aam');
    expect(roman('mango')).not.toContain('am');
    expect(roman('house')).toContain('gher');
    expect(soundItem('word_house')).toBeUndefined();
  });
  test('bare "i" and "o" are not Roman answers for ای and او', () => {
    expect(soundItem('ee').ur.roman).not.toContain('i');
    expect(soundItem('oo').ur.roman).not.toContain('o');
    expect(SOUND_IMITATION.items.length).toBeGreaterThan(0);
  });
  test('Urdu balloon counter reads "n out of total"', () => {
    expect(BLOW_TEXT.ur.balloonOf(1, 3)).toBe('غبارہ 3 میں سے 1');
  });
});

describe('heard card (L6, L7)', () => {
  test('a recognised answer shows at least 2 dots', () => {
    expect(heardView({ status: 'recognized', heard: 'ma', score: 45 }).level).toBe(2);
    expect(heardView({ status: 'recognized', heard: 'ma', score: 100 }).level).toBe(3);
    expect(heardView({ status: 'incorrect', heard: 'ma', score: 30 }).level).toBe(1);
  });
  test.each(['Thank you.', 'Thanks for watching!', 'Please subscribe', 'شکریہ', '[BLANK_AUDIO]', '*cough*', '(music)'])('%s is hidden', (heard) => {
    expect(heardView({ status: 'incorrect', heard, score: 0 })).toBeNull();
    expect(isHallucination(heard)).toBe(true);
  });
  test('real words are shown without punctuation', () => {
    expect(heardView({ status: 'incorrect', heard: 'Banana.', score: 0 }).heard).toBe('Banana');
    expect(isHallucination('apple')).toBe(false);
    expect(cleanTranscript('Banana.')).toBe('Banana');
  });
});

describe('final review fixes: Urdu nasal, repeated syllable, "I am" never means mango', () => {
  test('ماں passes ما and آں passes آ at level 1 (ں is a nasal, not a consonant)', () => {
    expect(scoreImitation('ماں', ['ما', 'ma', 'maa'], 1).score).toBeGreaterThanOrEqual(40);
    expect(scoreImitation('آں', ['آ', 'آہ', 'aa', 'ah'], 1).score).toBeGreaterThanOrEqual(40);
  });
  test('a repeated syllable (Mama, ماما) passes ma at level 1, a different one (Dada) does not', () => {
    expect(scoreImitation('Mama', ['ma', 'maa'], 1).score).toBe(85);
    expect(scoreImitation('ماما', ['ما'], 1).score).toBe(85);
    expect(scoreImitation('Dada', ['ma', 'maa'], 1).score).toBe(0);
  });
  test('"I am" is not the word mango (آم / aam)', () => {
    expect(scoreClarity('I am', 'aam').score).toBeLessThan(60);
    expect(scoreClarity('I am', 'آم').score).toBeLessThan(60);
  });
});

describe('one Urdu word that Whisper wrote in pieces', () => {
  test('is matched with the spaces removed', () => {
    expect(scoreClarity('کی تاب', 'کتاب').score).toBeGreaterThanOrEqual(60);
  });
  test('different words still fail when joined', () => {
    expect(scoreClarity('کی بات', 'کتاب').score).toBeLessThan(60);
  });
  test('English words are never joined', () => {
    expect(scoreClarity('wa ter', 'water').score).toBeLessThan(60);
  });
});

describe('آم and words that sound exactly like it', () => {
  test.each(['ام', 'عام'])('%s passes for آم', (w) => expect(scoreClarity(w, 'آم').score).toBeGreaterThanOrEqual(60));
  test.each(['نام', 'کام', 'ہم', 'عمر'])('%s does not pass for آم', (w) => expect(scoreClarity(w, 'آم').score).toBeLessThan(60));
});

describe('level 2 allows one o/u slip when both consonants are right', () => {
  test.each(['tota', 'تاتو'])('%s passes for ta-ta', (heard) => expect(scoreImitation(heard, ['ta-ta', 'tata', 'تاتا'], 2).score).toBe(70));
  test.each(['toto', 'pata', 'dada', 'ta', 'tati'])('%s does not', (heard) => expect(scoreImitation(heard, ['ta-ta', 'tata', 'تاتا'], 2).score).toBeLessThan(L2_PASS));
});
