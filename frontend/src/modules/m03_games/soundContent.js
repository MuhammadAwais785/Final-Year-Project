import { SOUND_WORDS, soundMinAge } from '../../../../backend/src/shared/practiceCatalog';
import { natureItems } from '../../../../backend/src/shared/natureSounds';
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
const P_FROM_AGE = soundMinAge('pa');
const EAR = 'listen';
// For short sounds a letter name can model the wrong sound. Start with a
// movement or rhythm, then practise one sound before the full imitation.
const makeSound = (id, icon, en, ur, minAge, level = 1) => ({
  ...makeWordItem(id, en, ur, level), icon, ...(minAge ? { minAge } : {}),
});

function makePair(en, ur, minAge) {
  const id = `${en}-${en}`;
  return makeSound(id, EAR, {
    accepted: [id, `${en} ${en}`, en + en],
    clue: 'Clap twice. One sound for each clap.',
    startCue: `Start with “${en}”. Now say it twice.`,
  }, {
    accepted: [ur + ur, `${ur} ${ur}`], roman: [en + en],
    clue: 'دو بار تالی بجائیں۔ ہر تالی پر ایک آواز نکالیں۔',
    startCue: `پہلے ${ur} بولیں۔ اب دو بار بولیں۔`,
  }, minAge, 2);
}

// Level 3 keeps the object's clues and Urdu spellings. English accepts only the target word.
function makeWord(id) {
  const o = objectItem(id);
  return { ...makeWordItem(`word_${id}`, { accepted: [o.en.word], clue: o.en.clue }, o.ur, 3), icon: o.icon };
}

export const SOUND_IMITATION = {
  version: 'v2',
  items: [
    makeSound('aa', 'aa',
      { accepted: ['aa', 'ah'], clue: 'Open your mouth wide.', startCue: 'Hold the sound “aa”.' },
      { accepted: ['آ', 'آہ'], roman: ['aa', 'ah'], clue: 'منہ کھولیں۔', startCue: 'آ کی آواز لمبی نکالیں۔' }),
    makeSound('ee', 'ee',
      { accepted: ['ee'], clue: 'Give me a big smile.', startCue: 'Keep smiling and say “ee”.' },
      { accepted: ['ای'], roman: ['ee'], clue: 'خوب مسکرائیں۔', startCue: 'مسکراتے ہوئے ای بولیں۔' }),
    makeSound('oo', 'oo',
      { accepted: ['oo', 'ooh'], clue: 'Make your lips round.', startCue: 'Hold the sound “oo”.' },
      { accepted: ['او'], roman: ['oo'], clue: 'ہونٹ گول کریں۔', startCue: 'او کی آواز لمبی نکالیں۔' }),
    makeSound('ma', EAR,
      { accepted: ['ma', 'maa'], clue: 'Bring your lips together.', startCue: 'Hum “mmm”, then open your mouth.' },
      { accepted: ['ما'], roman: ['ma', 'maa'], clue: 'ہونٹ ملائیں۔', startCue: 'پہلے م کی آواز نکالیں، پھر منہ کھولیں۔' }),
    makeSound('ba', EAR,
      { accepted: ['ba', 'baa'], clue: 'Bring your lips together.', startCue: 'Open your lips as you say “ba”.' },
      { accepted: ['با'], roman: ['ba', 'baa'], clue: 'ہونٹ ملائیں۔', startCue: 'با کہتے ہوئے ہونٹ کھولیں۔' }),
    makeSound('pa', EAR,
      { accepted: ['pa', 'paa'], clue: 'Blow a little puff of air.', startCue: 'Try “pa” with a little puff.' },
      { accepted: ['پا'], roman: ['pa', 'paa'], clue: 'ہلکی سی پھونک ماریں۔', startCue: 'ہلکی سی پھونک کے ساتھ پا بولیں۔' }, P_FROM_AGE),

    makePair('ba', 'با'),
    makePair('ma', 'ما'),
    makePair('pa', 'پا', P_FROM_AGE),
    makePair('ta', 'تا'),
    makePair('da', 'دا'),
    makePair('na', 'نا'),

    ...SOUND_WORDS.map(makeWord),
    ...natureItems.map(({ id, icon, level, en, ur, mode }) => ({
      ...makeWordItem(id, en, ur, level), icon, mode,
    })),
  ],
};

const byId = new Map(SOUND_IMITATION.items.map((item) => [item.id, item]));
export const soundItem = (id) => byId.get(id);

export const soundItemIds = (level = 1, mode = 'speech') => SOUND_IMITATION.items
  .filter((item) => item.level === level && (item.mode ?? 'speech') === mode)
  .map((item) => item.id);

export const soundIdsForAge = (ids, age) => ids.filter((id) => {
  const item = soundItem(id);
  return item && !(age < item.minAge);
});
