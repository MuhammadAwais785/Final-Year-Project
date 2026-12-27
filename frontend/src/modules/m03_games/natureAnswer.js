import { imitationPassThreshold, normaliseTranscript, scoreClarity } from '../m04_speech_ai/ClarityScorer';

// The ordinary word scorer can accept one word anywhere in a transcript.
// For imitation, require the whole pattern in order. A single call must not
// pass a double call, or the creature's name alone pass a name + call.
function patternScore(heard, target, level) {
  const expected = normaliseTranscript(target).split(' ');
  if (level === 2 && heard.length === 1 && heard[0] === expected.join('')) return 100;
  if (heard.length !== expected.length) return 0;
  return Math.min(...expected.map((part, index) => scoreClarity(heard[index], part).score));
}

export function evaluateNatureAnswer(result, item, language) {
  if (!['recognized', 'incorrect'].includes(result.status)) return result;
  const transcript = typeof result.heard === 'string'
    ? normaliseTranscript(result.heard.replace(/[-–,]/g, ' ')) : '';
  if (!transcript) return { ...result, status: 'inconclusive', score: 0 };
  const { accepted, roman = [] } = item[language];
  const heard = transcript.split(' ');
  const score = Math.max(...[...accepted, ...roman].map((target) => patternScore(heard, target, item.level)));
  const status = score >= imitationPassThreshold(item.level) ? 'recognized' : 'incorrect';
  return { ...result, status, score };
}
