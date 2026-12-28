import { LEVELS, SPEECH, SPEECH_AUDIO } from '../../utils/constants';
import { scoreClarity, scoreImitation } from './ClarityScorer';
import { classifyScore, scoringPolicy } from './speechPolicy';
import { inspectTranscript } from './transcript';

export const NO_RESPONSE = { heard: null, confidence: 0, score: null, status: 'no_response' };
export const INCONCLUSIVE = { heard: null, confidence: 0, score: null, status: 'inconclusive' };

/**
 * Confidence rule. whisper.rn gives no per-word probability, so we derive it from the audio:
 *  - 0.85 for a normal non-empty transcript;
 *  - 0.5 (below SPEECH.CONFIDENCE_MIN, so "inconclusive") when the text is suspiciously out of
 *    proportion with the audio: under 200 ms of voice (Whisper tends to invent words from a click),
 *    or 1.5 s+ of voice that produced a single character (not for Level 1, where one long "aa" is normal).
 *  - Level 1 sounds are short by nature, so under 200 ms they stay confident only when the voice is clearly
 *    loud (avgRms >= ENERGY_GOOD_RMS, like "آہ"); a quiet blip is more likely a click Whisper made a word of.
 */
export function transcriptConfidence(text, { durationMs = 0, avgRms = 0 } = {}, level) {
  if (durationMs < 200) return level === 1 && avgRms >= SPEECH_AUDIO.ENERGY_GOOD_RMS ? 0.85 : 0.5;
  if (level !== 1 && durationMs >= 1500 && text.replace(/\s/g, '').length < 2) return 0.5;
  return 0.85;
}

/**
 * Loudness can help detect speech. An actual transcript is needed to score it (BR-22).
 */
export function evaluateTranscript({ heard, confidence, acceptedAnswers = [], language, level, audioStats, policy } = {}) {
  const { text: cleanHeard, unusable } = inspectTranscript(heard);
  if (!cleanHeard && (audioStats?.durationMs ?? 0) < SPEECH_AUDIO.MIN_VOICED_MS) {
    return { ...NO_RESPONSE };
  }
  if (confidence === undefined) {
    confidence = audioStats ? transcriptConfidence(cleanHeard, audioStats, level) : 0.85;
  }
  if (unusable || !Number.isFinite(confidence) || confidence > 1) {
    return { ...INCONCLUSIVE };
  }
  if (confidence < SPEECH.CONFIDENCE_MIN) {
    return { ...INCONCLUSIVE, confidence: Math.max(0, confidence) };
  }

  const useImitation = LEVELS.includes(level);
  const thresholds = policy ?? scoringPolicy({ language, level, task: useImitation ? 'imitation' : 'word' });
  const score = useImitation
    ? scoreImitation(cleanHeard, acceptedAnswers, level, thresholds).score
    : scoreClarity(cleanHeard, acceptedAnswers, thresholds.correct).score;

  return {
    heard: cleanHeard,
    confidence,
    score,
    status: classifyScore(score, thresholds),
  };
}
