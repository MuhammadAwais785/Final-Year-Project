// The game, its progress rules and the API must agree on which prompts
// a child can actually encounter (BR-15 and BR-18).
const { CHILD_AGE } = require('./childProfilePolicy');
const { namingItems } = require('./namingCatalog');
const { coloursAtLevel } = require('./colourCatalog');
const { natureItems } = require('./natureSounds');

const ACTIVITIES = Object.freeze({
  OBJECT_NAMING: 'object_naming', COLOUR_MATCHING: 'colour_matching', SOUND_IMITATION: 'sound_imitation'
});
const LEVELS = Object.freeze([1, 2, 3]);
const ROUND_SIZE = 6;
const SOUND_WORDS = ['ball', 'cat', 'dog', 'fish', 'milk', 'sun'];
const SPEECH = [
  ['aa', 'ee', 'oo', 'ma', 'ba', 'pa'],
  ['ba-ba', 'ma-ma', 'pa-pa', 'ta-ta', 'da-da', 'na-na'],
  SOUND_WORDS.map((word) => `word_${word}`)
];
const soundIds = [...SPEECH.flat(), ...natureItems.map((item) => item.id)];
const soundMinAge = (id) => id === 'pa' || id === 'pa-pa' ? 4 : CHILD_AGE.MIN;

// Snapshot the content band, not the child's date of birth. A birthday
// changes the next pool without rewriting which words a past round needed.
const BANDS = Object.freeze([3, 4, 5]);
function practiceAge(age) {
  return Number.isInteger(age) && age >= CHILD_AGE.MIN && age <= CHILD_AGE.MAX ? age : CHILD_AGE.MIN;
}
const contentBand = (age) => Math.min(practiceAge(age), BANDS[BANDS.length - 1]);

function buildPool(activity, level, band) {
  if (activity === ACTIVITIES.SOUND_IMITATION) {
    const classic = SPEECH[level - 1].filter((id) => soundMinAge(id) <= band);
    const nature = natureItems.filter((item) => item.level === level).map((item) => item.id);
    return [...classic, ...nature];
  }
  const items = activity === ACTIVITIES.COLOUR_MATCHING
    ? coloursAtLevel(level) : namingItems.filter((item) => item.level === level);
  return items.filter((item) => item.minAge <= band).map((item) => item.id);
}

const pools = new Map();
for (const activity of Object.values(ACTIVITIES)) {
  for (const level of LEVELS) {
    for (const band of BANDS) {
      pools.set(`${activity}/${level}/${band}`, Object.freeze(buildPool(activity, level, band)));
    }
  }
}

function practiceIds(activity, level, age) {
  return pools.get(`${activity}/${level}/${contentBand(age)}`) || [];
}

module.exports = {
  ACTIVITIES, LEVELS, ROUND_SIZE, SOUND_WORDS, soundIds, soundMinAge,
  BANDS, contentBand, practiceAge, practiceIds
};
