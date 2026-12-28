import { colourItem } from '../m03_games/colourContent';
import { objectItem } from '../m03_games/objectNamingContent';
import { soundItem } from '../m03_games/soundContent';
import { INSIGHTS } from './insightText';
import { PRACTICE_TEXT, shortDate, shortTime } from './practiceText';

export function dateLabel(at, language) {
  return shortDate(at, language) + ' ' + new Date(at).getFullYear();
}

export function stamp(at, language) {
  return dateLabel(at, language) + ' · ' + shortTime(at);
}

export function duration(ms, language) {
  if (!Number.isFinite(ms)) return INSIGHTS[language].untimed;
  const seconds = Math.round(ms / 1000);
  return PRACTICE_TEXT[language].duration(Math.floor(seconds / 60), seconds % 60);
}

export function promptName(id, language) {
  const item = id && (objectItem(id) || colourItem(id) || soundItem(id));
  return item?.[language]?.word || id || (language === 'ur' ? 'مشق' : 'Practice item');
}
