const { CHILD_AGE } = require('../shared/childProfilePolicy');
const { LEVELS } = require('../shared/practiceCatalog');
const { namingItems, NAMING_AREAS } = require('../shared/namingCatalog');
const { colourItems } = require('../shared/colourCatalog');
const { audioReference } = require('./wordAudio');

const languages = ['en', 'ur'];
const categories = [...NAMING_AREAS, 'colours', 'sounds'];
const clean = value => typeof value === 'string' ? value.normalize('NFC').trim().replace(/\s+/g, ' ') : '';

function canonical(text) {
  return text.normalize('NFKC').toLowerCase().replace(/[\u064B-\u065F\u0670\u0640\u200B-\u200F\uFEFF]/g, '')
    .replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ').trim();
}

function parseWord(input, requireAudio = false) {
  const errors = {};
  const clips = [];
  const source = input || {};
  const { category, level, minAge } = source;
  if (!categories.includes(category)) errors.category = 'chooseCategory';
  if (!LEVELS.includes(level)) errors.level = 'chooseLevel';
  if (!Number.isInteger(minAge) || minAge < CHILD_AGE.MIN || minAge > CHILD_AGE.MAX) errors.minAge = 'chooseAge';
  const swatch = category === 'colours' ? clean(source.swatch).toUpperCase() : null;
  if (category === 'colours' && !/^#[A-F0-9]{6}$/.test(swatch)) errors.swatch = 'colourCode';

  function mapping(lang) {
    const fields = source[lang] || {};
    function list(name, required = false) {
      const raw = fields[name] ?? [];
      const values = Array.isArray(raw) ? raw.map(clean) : [];
      if (!Array.isArray(raw) || (required && !values.length) || values.length > 24 ||
          values.some(value => !canonical(value) || value.length > 80)) {
        errors[lang + '.' + name] = 'invalidList';
      }
      return [...new Set(values)];
    }
    const accepted = list('accepted', true);
    const key = canonical(accepted[0] || '');
    if (!key || !(lang === 'en' ? /[a-z]/ : /[\u0621-\u063A\u0641-\u064A\u0671-\u06D3]/).test(key)) {
      errors[lang + '.accepted'] = 'translationRequired';
    }
    const clue = clean(fields.clue);
    if (!clue || clue.length > 300) errors[lang + '.clue'] = 'invalidClue';
    const roman = lang === 'ur' ? list('roman', true) : [];
    if (roman.some(value => !/[a-z]/i.test(value))) errors['ur.roman'] = 'translationRequired';
    const audio = audioReference(fields.audio, clips);
    if (audio === false) errors[lang + '.audio'] = 'invalidAudio';
    else if (requireAudio && !audio) errors[lang + '.audio'] = 'audioRequired';
    return {
      key, accepted, clue, audio, phonemes: list('phonemes'), variants: list('variants'),
      ...(lang === 'ur' && { roman })
    };
  }
  const content = { category, level, minAge, swatch, en: mapping('en'), ur: mapping('ur') };
  return { content, clips, errors };
}

// Compare the primary spelling in each language. Some valid synonyms overlap.
function indexNames(entries, exceptId) {
  const names = { en: new Set(), ur: new Set() };
  function add(word) {
    if (word) for (const lang of languages) names[lang].add(word[lang].key);
  }
  for (const entry of entries) {
    if (entry.id === exceptId) continue;
    if (entry.active) add(entry.published);
    add(entry.draft);
  }
  return (word, errors) => {
    for (const lang of languages) {
      if (names[lang].has(word[lang].key)) errors[lang + '.accepted'] = 'duplicateWord';
    }
    if (!Object.keys(errors).length) add(word);
  };
}

function bundledWords() {
  return [...namingItems, ...colourItems].map(({ id, skill, ...word }) => {
    const { content } = parseWord({ ...word, category: skill || 'colours' });
    return { id, content };
  });
}

module.exports = { parseWord, indexNames, bundledWords };
