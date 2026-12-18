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
 * silence and unclear audio (BR-22) show nothing, so the child never sees a guess from noise.
 */
export function heardView(result) {
  if (!result || (result.status !== 'recognized' && result.status !== 'incorrect')) return null;
  const heard = typeof result.heard === 'string' ? result.heard.trim().split(/\s+/).slice(0, 3).join(' ') : '';
  return heard ? { heard, level: clarityLevel(result.score) } : null;
}

/** One entry per prompt of the round, in order, with the best score across its attempts (UI-4 summary). */
export function wordClarity(round) {
  const best = new Map();
  for (const a of round.attemptLog) {
    const s = Number.isFinite(a.score) ? a.score : 0;
    best.set(a.promptId, Math.max(best.get(a.promptId) ?? 0, s));
  }
  return [...new Set(round.promptIds)].filter((id) => best.has(id)).map((id) => ({ promptId: id, level: clarityLevel(best.get(id)) }));
}
