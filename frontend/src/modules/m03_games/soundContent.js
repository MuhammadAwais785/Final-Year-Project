import { makeWordItem } from './itemShape';
import { objectItem } from './objectNamingContent';

/**
 * Sound imitation content (UC-13). BR-10: English and Urdu for every target.
 * Levels (BR-16): 1 sounds, 2 syllables, 3 short words.
 * `accepted` lists only the target and close spellings: matching is stricter here (BR-16),
 * and no spelling may belong to two items.
 */

// Sound order by age (Ambreen & To 2026, 208 Urdu-speaking children in Punjab): b and m are acquired before 3;0,
// p by 3;6. A profile holds whole years, so p sounds wait until 4. The other Level 1-2 sounds are acquired by 3;0,
// except ta and da, whose ages we have not checked yet. Level 3 words are not filtered by age.
const P_FROM_AGE = 4;
const EAR = '👂';
const MOUTH = '👄';
const makeSound = (id, level, icon, en, ur, minAge) => ({ ...makeWordItem(id, en, ur, level), icon, ...(minAge ? { minAge } : {}) });

// Level 3 reuses the object words through the shared helper; English accepts only the word itself,
// Urdu keeps the object's own spellings (e.g. بال for ball). Level 1 has no bare "i"/"o" Roman spelling: they are fillers.
const makeWord = (id) => {
  const o = objectItem(id);
  return makeSound(`word_${id}`, 3, o.icon,
    { accepted: [o.en.word], clue: `Say the word: ${o.en.word}` },
    { accepted: o.ur.accepted, roman: o.ur.roman, clue: `یہ لفظ بولیں: ${o.ur.word}` });
};

export const SOUND_IMITATION = {
  version: 'v1',
  items: [
    makeSound('aa', 1, MOUTH, { accepted: ['aa', 'ah'], clue: 'Open your mouth wide: aa' }, { accepted: ['آ', 'آہ'], roman: ['aa', 'ah'], clue: 'منہ کھول کر بولیں: آ' }),
    makeSound('ee', 1, MOUTH, { accepted: ['ee'], clue: 'Smile big and say: ee' }, { accepted: ['ای'], roman: ['ee'], clue: 'مسکرا کر بولیں: ای' }),
    makeSound('oo', 1, MOUTH, { accepted: ['oo', 'ooh'], clue: 'Make your lips round: oo' }, { accepted: ['او'], roman: ['oo'], clue: 'ہونٹ گول کر کے بولیں: او' }),
    makeSound('ma', 1, EAR, { accepted: ['ma', 'maa'], clue: 'Press your lips together: ma' }, { accepted: ['ما'], roman: ['ma', 'maa'], clue: 'ہونٹ ملا کر بولیں: ما' }),
    makeSound('ba', 1, EAR, { accepted: ['ba', 'baa'], clue: 'Pop your lips open: ba' }, { accepted: ['با'], roman: ['ba', 'baa'], clue: 'ہونٹ کھول کر بولیں: با' }),
    makeSound('pa', 1, EAR, { accepted: ['pa', 'paa'], clue: 'Blow a little puff: pa' }, { accepted: ['پا'], roman: ['pa', 'paa'], clue: 'ہلکی سی پھونک کے ساتھ بولیں: پا' }, P_FROM_AGE),

    makeSound('ba-ba', 2, EAR, { accepted: ['ba-ba', 'ba ba', 'baba'], clue: 'Say ba two times: ba-ba' }, { accepted: ['بابا', 'با با'], roman: ['baba'], clue: 'با دو بار بولیں: بابا' }),
    makeSound('ma-ma', 2, EAR, { accepted: ['ma-ma', 'ma ma', 'mama'], clue: 'Say ma two times: ma-ma' }, { accepted: ['ماما', 'ما ما'], roman: ['mama'], clue: 'ما دو بار بولیں: ماما' }),
    makeSound('pa-pa', 2, EAR, { accepted: ['pa-pa', 'pa pa', 'papa'], clue: 'Say pa two times: pa-pa' }, { accepted: ['پاپا', 'پا پا'], roman: ['papa'], clue: 'پا دو بار بولیں: پاپا' }, P_FROM_AGE),
    makeSound('ta-ta', 2, EAR, { accepted: ['ta-ta', 'ta ta', 'tata'], clue: 'Say ta two times: ta-ta' }, { accepted: ['تاتا', 'تا تا'], roman: ['tata'], clue: 'تا دو بار بولیں: تاتا' }),
    makeSound('da-da', 2, EAR, { accepted: ['da-da', 'da da', 'dada'], clue: 'Say da two times: da-da' }, { accepted: ['دادا', 'دا دا'], roman: ['dada'], clue: 'دا دو بار بولیں: دادا' }),
    makeSound('na-na', 2, EAR, { accepted: ['na-na', 'na na', 'nana'], clue: 'Say na two times: na-na' }, { accepted: ['نانا', 'نا نا'], roman: ['nana'], clue: 'نا دو بار بولیں: نانا' }),

    ...['ball', 'cat', 'dog', 'fish', 'milk', 'sun'].map(makeWord),
  ],
};

export const soundItem = (id) => SOUND_IMITATION.items.find((i) => i.id === id);

export const soundItemIds = (level = 1) =>
  SOUND_IMITATION.items.filter((i) => i.level === level).map((i) => i.id);

/** Leaves out sounds most children of this age cannot say yet. An unknown age keeps them all. */
export const soundIdsForAge = (ids, age) => ids.filter((id) => !(age < soundItem(id)?.minAge));
