/**
 * Shared shape of a speech game item (BR-10: English and Urdu for every target word).
 * Used by object naming, colour matching and sound imitation.
 */
const target = ({ accepted, clue, startCue }) => ({
  word: accepted[0], accepted, clue, ...(startCue ? { startCue } : {}),
});

export const makeWordItem = (id, en, ur, level = 1) => ({
  id,
  level,
  en: target(en),
  // `roman`: Latin spellings of the Urdu word; Whisper often writes Urdu that way. Scored, not prompted.
  ur: { ...target(ur), roman: ur.roman ?? [] },
});

/** BR-13. A missing cue falls back to encouragement without charging a star. */
export function hintText(item, language, level) {
  if (!level || level < 1) return null;
  const { word, clue, startCue } = item[language];
  if (level === 1) return clue?.trim() || null;
  if (!word?.trim()) return null;
  if (level === 2) {
    if (startCue) return startCue;
    const first = Array.from(word)[0];
    return language === 'ur' ? `یہ "${first}" سے شروع ہوتا ہے۔` : `It starts with "${first}".`;
  }
  return language === 'ur' ? `میرے ساتھ بولیں: ${word}` : `Say it with me: ${word}`;
}

// Keep generated Urdu clips and live feedback on exactly the same wording.
export function hintLine(hint, status, text) {
  if (!hint) return null;
  return status === 'incorrect' ? `${text.somethingElse} ${hint}` : hint;
}
