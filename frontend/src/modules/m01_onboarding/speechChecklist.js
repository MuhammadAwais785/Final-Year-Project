import { objectItem } from '../m03_games/objectNamingContent';
import { soundItem } from '../m03_games/soundContent';
import { NAMING_TEXT } from '../m03_games/objectNamingText';
import { SOUND_TEXT } from '../m03_games/soundText';
import { BASELINE_CHECKLIST } from './baselineChecklist';

// A changed task set or scoring rule gets a new version. Historic scores stay comparable.
export const SPEECH_VERSIONS = { en: 'speech-v2-en', ur: 'speech-v2-ur' };
export const speechLanguage = (record) =>
  Object.keys(SPEECH_VERSIONS).find((lang) => SPEECH_VERSIONS[lang] === record?.checklistVersion);

function task(section, item) {
  const id = section === 'naming' ? item.id : `${section}_${item.id}`;
  return { id, section, item, word: { en: item.en.word, ur: item.ur.word } };
}

export const SPEECH_TASKS = [
  ...BASELINE_CHECKLIST.tasks.map(({ id }) => task('naming', objectItem(id))),
  ...['milk', 'book', 'mango', 'banana', 'ball'].map((id) => task('repeat', objectItem(id))),
  ...['aa', 'ee', 'oo', 'ma', 'ba'].map((id) => task('sound', soundItem(id))),
];

export function speechChecklist(language) {
  return { version: SPEECH_VERSIONS[language], tasks: SPEECH_TASKS };
}

export const taskById = new Map(SPEECH_TASKS.map((entry) => [entry.id, entry]));

export function promptLine(entry, language) {
  if (entry.section === 'naming') return NAMING_TEXT[language].ask;
  const ask = entry.section === 'sound' ? SOUND_TEXT[language].ask
    : language === 'ur' ? 'سنیں اور دہرائیں۔' : 'Listen and repeat.';
  return `${ask} ${entry.word[language]}`;
}
