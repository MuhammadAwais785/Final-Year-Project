import { normaliseTranscript } from '../m04_speech_ai/ClarityScorer';
import { isScoredStatus } from '../../../../backend/src/shared/speechScoring';
import { COLOUR_MATCHING } from './colourContent';

// Match complete colour names before their parts. In "dark blue", blue
// alone is not a second answer. In "blue or red", there is no clear choice.
function vocabulary(language) {
  const names = [];
  for (const item of COLOUR_MATCHING.items) {
    const { accepted, roman = [] } = item[language];
    for (const name of [...accepted, ...roman]) {
      names.push({ id: item.id, tokens: normaliseTranscript(name).split(' ') });
    }
  }
  return names.sort((a, b) => b.tokens.length - a.tokens.length);
}
const names = { en: vocabulary('en'), ur: vocabulary('ur') };

function heardColours(heard, language) {
  const words = normaliseTranscript(heard.replace(/[-–]/g, ' ')).split(' ');
  const found = new Set();
  for (let i = 0; i < words.length;) {
    const match = names[language].find(({ tokens }) =>
      tokens.every((word, j) => word === words[i + j]));
    if (match) found.add(match.id);
    i += match?.tokens.length ?? 1;
  }
  return found;
}

// Keep noise, silence and uncertain recordings under the recogniser's control.
// Only the temporary feedback card may retain the transcript.
export function evaluateColourAnswer(result, item, language) {
  if (typeof result.heard !== 'string' || !result.heard.trim() ||
      !isScoredStatus(result.status)) return result;
  const matches = heardColours(result.heard, language);
  if (matches.size > 1) return { ...result, status: 'inconclusive', score: null };
  if (matches.has(item.id)) {
    return result.status === 'recognized' ? result : { ...result, status: 'recognized', score: 100 };
  }
  if (matches.size || item.level === 3) return { ...result, status: 'incorrect', score: 0 };
  return result;
}
