/**
 * M04 — Speech AI: Phase 1 Offline Smoke Test Helper
 *
 * Times each complete recognition call, including setup and listening.
 * FR-13 needs a separate measurement from end of speech to first feedback.
 *
 */

const MAX_LATENCY_MS = 3000;

const SMOKE_PROMPTS = [
  { language: 'en', acceptedAnswers: ['apple'] },
  { language: 'ur', acceptedAnswers: ['سیب', 'سيب'] },
];

/**
 * Run both English ("apple") and Urdu ("سیب") recognition probes and measure latency.
 *
 * @param {object}   opts
 * @param {object}   opts.recognizer - speechRecognizer implementing recognize({ childId, acceptedAnswers, language, listenMs })
 * @param {string}   opts.childId - selected child with saved microphone consent
 * @param {number}   [opts.listenMs=4000]
 * @param {Function} [opts.now=Date.now]
 * @returns {Promise<{ passed: boolean, results: object[] }>}
 */
export async function runWhisperSmokeCheck({ recognizer, childId, listenMs = 4000, now = Date.now } = {}) {
  if (!recognizer || typeof recognizer.recognize !== 'function') {
    return { passed: false, results: [] };
  }

  const results = [];
  for (const probe of SMOKE_PROMPTS) {
    const startedAt = now();
    const res = await recognizer.recognize({
      childId,
      acceptedAnswers: probe.acceptedAnswers,
      language: probe.language,
      listenMs,
    });
    const latencyMs = Math.max(0, now() - startedAt);
    const failed = !res || Boolean(res.error);
    const ok = !failed && res.status === 'recognized' && latencyMs <= MAX_LATENCY_MS;
    results.push({
      language: probe.language,
      status: failed ? 'unavailable' : res.status,
      score: failed ? null : res.score,
      latencyMs,
      ok,
    });
  }

  return {
    passed: results.length === SMOKE_PROMPTS.length && results.every((r) => r.ok),
    results,
  };
}
