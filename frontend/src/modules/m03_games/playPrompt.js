import { LEVELS } from '../../utils/constants';
import { scoredResponse } from '../../../../backend/src/shared/difficultyPolicy';
import { isScoredStatus, SPEECH_STATUSES } from '../../../../backend/src/shared/speechScoring';
import { isHallucination } from '../m04_speech_ai/transcript';

// Bridges a game item to the recogniser and back to round.applyResult (FR-11, FR-12).
const generations = new WeakMap(); // recogniser -> listen/cancel counter, to drop stale results
const recoveryReasons = new Set(['phoneBlocked', 'consentNeeded', 'readFailed', 'microphone']);

// Every listen or cancel takes a new token; only the newest call's result counts.
function bump(recognizer) {
  const next = (generations.get(recognizer) || 0) + 1;
  generations.set(recognizer, next);
  return next;
}

/**
 * Return an answer, a technical error, or null for a superseded listen.
 * `level` (1-3) is sent only when given: sound imitation scores sounds, syllables and words
 * with level thresholds (BR-16); the word games keep the normal pass score.
 */
export async function listenForPrompt(recognizer, item, language, listenMs, {
  level, policy, childId, onPhase, onSpeechEnd,
} = {}) {
  const gen = bump(recognizer);
  const currentOnly = (callback) => (value) => {
    if (generations.get(recognizer) === gen) callback(value);
  };
  const result = await recognizer.recognize({
    // Urdu also accepts Roman spellings, since Whisper may write Urdu words in Latin letters.
    acceptedAnswers: language === 'ur' ? [...item.ur.accepted, ...(item.ur.roman ?? [])] : item[language].accepted,
    language,
    listenMs,
    ...(policy ? { measureResponse: true } : {}),
    ...(onPhase ? { onPhase: currentOnly(onPhase) } : {}),
    ...(onSpeechEnd ? { onSpeechEnd: currentOnly(onSpeechEnd) } : {}),
    ...(childId ? { childId } : {}),
    ...(LEVELS.includes(level) ? { level } : {}),
    ...(policy ? { policy } : {}),
  });
  if (generations.get(recognizer) !== gen) return null;
  if (result?.error) return { error: recoveryReasons.has(result.error) ? result.error : 'engine' };
  if (!SPEECH_STATUSES.includes(result?.status)) return { error: 'engine' };
  // `heard` is for the on-screen card only; callers must not store it (BR-20).
  const { status, heard } = result;
  const response = scoredResponse(result);
  if (isScoredStatus(status) && (response.score === null || isHallucination(heard))) {
    return { status: 'inconclusive', score: null, heard: null };
  }
  return { status, heard, ...response };
}

// Use this instead of recognizer.cancel() so a late result is ignored.
export function cancelListening(recognizer) {
  bump(recognizer);
  recognizer.cancel();
}
