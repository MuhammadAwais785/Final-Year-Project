import { cleanTranscript, isHallucination } from '../m04_speech_ai/transcript';

// Pure helpers for showing the AI's work (task 19). No React, no storage.
// BR-20: the heard text is shown for the current prompt only; nothing here saves or logs it.

/** Clarity meter level 0-3 from a 0-100 score: 85+ = 3, 60+ = 2, above 0 = 1. */
export function clarityLevel(score) {
  if (!(score > 0)) return 0;
  if (score >= 85) return 3;
  if (score >= 60) return 2;
  return 1;
}

/**
 * What the "I heard" card shows, or null. Only recognised / incorrect answers with some text qualify;
 * silence, unclear audio (BR-22), noise tokens and known Whisper hallucinations ("Thank you.") show nothing,
 * so the child never sees a guess from noise. A passed answer shows at least 2 dots (positive feedback only).
 */
export function heardView(result) {
  if (!result || (result.status !== 'recognized' && result.status !== 'incorrect')) return null;
  if (typeof result.heard !== 'string' || isHallucination(result.heard)) return null;
  const heard = cleanTranscript(result.heard).split(' ').slice(0, 3).join(' ');
  const level = clarityLevel(result.score);
  return heard ? { heard, level: result.status === 'recognized' ? Math.max(2, level) : level } : null;
}

/** One entry per prompt of the round, in order, with the best score across its attempts (UI-4 summary). */
export function wordClarity(round) {
  const best = new Map();
  const missed = new Set();
  const improved = new Set();
  for (const a of round.attemptLog) {
    if (a.status === 'incorrect') missed.add(a.promptId);
    if (a.status === 'recognized' && missed.has(a.promptId) && Number.isFinite(a.score) && a.judgedBy !== 'parent') {
      improved.add(a.promptId);
    }
    const s = Number.isFinite(a.score) ? a.score : 0;
    best.set(a.promptId, Math.max(best.get(a.promptId) ?? 0, s));
  }
  return [...new Set(round.promptIds)].filter((id) => best.has(id)).map((id) => ({
    promptId: id, level: clarityLevel(best.get(id)), ...(improved.has(id) ? { improved: true } : {}),
  }));
}
