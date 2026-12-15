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

/** True when Whisper returned something, but only noise tokens (no words). */
export function isNoiseOnly(raw) {
  return typeof raw === 'string' && raw.trim() !== '' && cleanTranscript(raw) === '';
}
