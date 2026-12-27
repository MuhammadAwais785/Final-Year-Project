const { SOUND_WORDS } = require('../shared/practiceCatalog');
const { natureItems } = require('../shared/natureSounds');
const { colourItems, coloursAtLevel } = require('../shared/colourCatalog');
const { namingItems } = require('../shared/namingCatalog');

// The API versions the combined activities independently of the baseline.
const CONTENT_VERSION = 'v4';

// Preserve the legacy response for the original pictures. The app uses
// picture IDs to resolve the bundled artwork, including all new vocabulary.
const legacyIcons = {
  apple: '🍎', banana: '🍌', mango: '🥭', ball: '⚽', cat: '🐱', dog: '🐶', fish: '🐟', duck: '🦆',
  bird: '🐦', car: '🚗', book: '📖', milk: '🥛', egg: '🥚', sun: '☀️', tree: '🌳', house: '🏠'
};
const OBJECT_ITEMS = namingItems.map((item) => ({
  ...item, icon: legacyIcons[item.id] || item.id
}));

const SOUND_LEVEL_3_WORDS = SOUND_WORDS.map((id) => {
  const item = OBJECT_ITEMS.find((o) => o.id === id);
  return {
    id: `word_${id}`,
    icon: item.icon,
    level: 3,
    en: { accepted: [item.en.accepted[0]], clue: `Say the word: ${item.en.accepted[0]}` },
    ur: { accepted: [item.ur.accepted[0]], clue: `یہ لفظ بولیں: ${item.ur.accepted[0]}` }
  };
});

const GAME_CATALOG = {
  object_naming: {
    id: 'object_naming',
    available: true,
    title: { en: 'What is this?', ur: 'یہ کیا ہے؟' },
    items: OBJECT_ITEMS
  },
  colour_matching: {
    id: 'colour_matching',
    available: true,
    title: { en: 'Colours', ur: 'رنگ' },
    items: colourItems
  },
  sound_imitation: {
    id: 'sound_imitation',
    available: true,
    title: { en: 'Copy the sound', ur: 'آواز دہرائیں' },
    items: [
      { id: 'aa', icon: '👄', level: 1, en: { accepted: ['aa', 'ah'], clue: 'Open your mouth wide: aa' }, ur: { accepted: ['آ', 'آہ'], clue: 'منہ کھول کر بولیں: آ' } },
      { id: 'ee', icon: '👄', level: 1, en: { accepted: ['ee'], clue: 'Smile big and say: ee' }, ur: { accepted: ['ای'], clue: 'مسکرا کر بولیں: ای' } },
      { id: 'oo', icon: '👄', level: 1, en: { accepted: ['oo', 'ooh'], clue: 'Make your lips round: oo' }, ur: { accepted: ['او'], clue: 'ہونٹ گول کر کے بولیں: او' } },
      { id: 'ma', icon: '👂', level: 1, en: { accepted: ['ma', 'maa'], clue: 'Press your lips together: ma' }, ur: { accepted: ['ما'], clue: 'ہونٹ ملا کر بولیں: ما' } },
      { id: 'ba', icon: '👂', level: 1, en: { accepted: ['ba', 'baa'], clue: 'Pop your lips open: ba' }, ur: { accepted: ['با'], clue: 'ہونٹ کھول کر بولیں: با' } },
      { id: 'pa', icon: '👂', level: 1, en: { accepted: ['pa', 'paa'], clue: 'Blow a little puff: pa' }, ur: { accepted: ['پا'], clue: 'ہلکی سی پھونک کے ساتھ بولیں: پا' } },
      { id: 'ba-ba', icon: '👂', level: 2, en: { accepted: ['ba-ba', 'ba ba', 'baba'], clue: 'Say ba two times: ba-ba' }, ur: { accepted: ['بابا', 'با با'], clue: 'با دو بار بولیں: بابا' } },
      { id: 'ma-ma', icon: '👂', level: 2, en: { accepted: ['ma-ma', 'ma ma', 'mama'], clue: 'Say ma two times: ma-ma' }, ur: { accepted: ['ماما', 'ما ما'], clue: 'ما دو بار بولیں: ماما' } },
      { id: 'pa-pa', icon: '👂', level: 2, en: { accepted: ['pa-pa', 'pa pa', 'papa'], clue: 'Say pa two times: pa-pa' }, ur: { accepted: ['پاپا', 'پا پا'], clue: 'پا دو بار بولیں: پاپا' } },
      { id: 'ta-ta', icon: '👂', level: 2, en: { accepted: ['ta-ta', 'ta ta', 'tata'], clue: 'Say ta two times: ta-ta' }, ur: { accepted: ['تاتا', 'تا تا'], clue: 'تا دو بار بولیں: تاتا' } },
      { id: 'da-da', icon: '👂', level: 2, en: { accepted: ['da-da', 'da da', 'dada'], clue: 'Say da two times: da-da' }, ur: { accepted: ['دادا', 'دا دا'], clue: 'دا دو بار بولیں: دادا' } },
      { id: 'na-na', icon: '👂', level: 2, en: { accepted: ['na-na', 'na na', 'nana'], clue: 'Say na two times: na-na' }, ur: { accepted: ['نانا', 'نا نا'], clue: 'نا دو بار بولیں: نانا' } },
      ...SOUND_LEVEL_3_WORDS,
      ...natureItems
    ]
  }
};

function badRequest(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

function listActivities() {
  return Object.values(GAME_CATALOG).map(({ id, available, title, items }) => ({
    id,
    available,
    title,
    itemCount: items.length
  }));
}

function getGameContent({ activity, level } = {}) {
  let keys = Object.keys(GAME_CATALOG);
  if (activity !== undefined) {
    if (!Object.prototype.hasOwnProperty.call(GAME_CATALOG, activity)) {
      throw badRequest('Unknown game activity');
    }
    keys = [activity];
  }

  let parsedLevel = null;
  if (level !== undefined) {
    parsedLevel = Number(level);
    if (!Number.isInteger(parsedLevel) || parsedLevel < 1 || parsedLevel > 3) {
      throw badRequest('level must be an integer between 1 and 3');
    }
  }

  const activities = {};
  for (const key of keys) {
    const entry = GAME_CATALOG[key];
    let items = entry.items;
    if (parsedLevel !== null) {
      items = key === 'colour_matching'
        ? coloursAtLevel(parsedLevel)
        : items.filter((item) => item.level === parsedLevel);
    }
    activities[key] = {
      id: entry.id,
      available: entry.available,
      title: entry.title,
      items
    };
  }

  return { version: CONTENT_VERSION, activities };
}

const BASELINE_CHECKLIST = {
  version: 'v1',
  tasks: [
    { id: 'apple', icon: '🍎', word: { en: 'apple', ur: 'سیب' } },
    { id: 'ball', icon: '⚽', word: { en: 'ball', ur: 'گیند' } },
    { id: 'cat', icon: '🐱', word: { en: 'cat', ur: 'بلی' } },
    { id: 'dog', icon: '🐶', word: { en: 'dog', ur: 'کتا' } },
    { id: 'fish', icon: '🐟', word: { en: 'fish', ur: 'مچھلی' } },
    { id: 'car', icon: '🚗', word: { en: 'car', ur: 'گاڑی' } },
    { id: 'book', icon: '📖', word: { en: 'book', ur: 'کتاب' } },
    { id: 'milk', icon: '🥛', word: { en: 'milk', ur: 'دودھ' } },
    { id: 'sun', icon: '☀️', word: { en: 'sun', ur: 'سورج' } },
    { id: 'house', icon: '🏠', word: { en: 'house', ur: 'گھر' } }
  ]
};

function getBaselineChecklist() {
  return {
    version: BASELINE_CHECKLIST.version,
    tasks: BASELINE_CHECKLIST.tasks.map((t) => ({
      id: t.id,
      icon: t.icon,
      word: { ...t.word }
    }))
  };
}

module.exports = {
  CONTENT_VERSION,
  GAME_CATALOG,
  BASELINE_CHECKLIST,
  listActivities,
  getGameContent,
  getBaselineChecklist
};
