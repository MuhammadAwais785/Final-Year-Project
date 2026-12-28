/**
 * M04 — Speech AI: tidy a raw Whisper transcript before scoring.
 * Whisper adds non-speech tokens ("[BLANK_AUDIO]", "(music)", "*cough*") and punctuation;
 * none of it is something the child said.
 */

/** Text with non-speech tokens and punctuation removed. '' means Whisper heard no words. */
export function cleanTranscript(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*|♪[^♪]*♪/g, ' ')
    .replace(/[.,!?;:"'`~\-_…،؛؟۔]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Phrases Whisper invents from silence, clicks and room noise (subtitle-style endings). Never a child's answer.
const HALLUCINATION = new RegExp([
  '^(?:thank you|thanks|thank you very much|thank you for watching|thanks for watching|bye|bye bye|you)$',
  'subscribe', 'for watching', 'see you (?:next|in the)', 'subtitles?', 'amara\\.org',
  '\\u0634\\u06A9\\u0631\\u06CC\\u06C1', // شکریہ
  '\\u0633\\u0628\\u0633\\u06A9\\u0631\\u0627\\u0626\\u0628', // سبسکرائب
  '\\u0646\\u0627\\u0638\\u0631\\u06CC\\u0646', // ناظرین
].join('|'), 'i');

// The model and the feedback card need both the cleaned text and the same
// noise decision. The unmodified model output must never go to the card.
export function inspectTranscript(raw) {
  const text = cleanTranscript(raw);
  return { text, unusable: !text || HALLUCINATION.test(text) };
}

export function isHallucination(raw) {
  return inspectTranscript(raw).unusable;
}
