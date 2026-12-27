import { LEVELS } from '../../utils/constants';

// Bridges a game item to the recogniser and back to round.applyResult (FR-11, FR-12).
const generations = new WeakMap(); // recogniser -> listen/cancel counter, to drop stale results

// Every listen or cancel takes a new token; only the newest call's result counts.
function bump(recognizer) {
  const next = (generations.get(recognizer) || 0) + 1;
  generations.set(recognizer, next);
  return next;
}

/**
 * Result for round.applyResult, or null if cancelled or replaced by a newer listen.
 * `level` (1-3) is sent only when given: sound imitation scores sounds, syllables and words
 * with level thresholds (BR-16); the word games keep the normal pass score.
 */
export async function listenForPrompt(recognizer, item, language, listenMs, { level, childId, onPhase } = {}) {
  const gen = bump(recognizer);
  const reportPhase = (phase) => {
    if (generations.get(recognizer) === gen) onPhase(phase);
  };
  const { status, score, heard } = await recognizer.recognize({
    // Urdu also accepts Roman spellings, since Whisper may write Urdu words in Latin letters.
    acceptedAnswers: language === 'ur' ? [...item.ur.accepted, ...(item.ur.roman ?? [])] : item[language].accepted,
    language,
    listenMs,
    ...(onPhase ? { onPhase: reportPhase } : {}),
    ...(childId ? { childId } : {}),
    ...(LEVELS.includes(level) ? { level } : {}),
  });
  if (generations.get(recognizer) !== gen) return null;
  // `heard` is for the on-screen card only; callers must not store it (BR-20).
  return { status, score, heard };
}

// Use this instead of recognizer.cancel() so a late result is ignored.
export function cancelListening(recognizer) {
  bump(recognizer);
  recognizer.cancel();
}
