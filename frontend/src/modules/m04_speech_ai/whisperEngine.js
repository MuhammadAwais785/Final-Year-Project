/**
 * M04 — Speech AI: Real on-device Whisper recogniser wrapper (whisper.rn)
 *
 * Implements the exact M04 contract (README.md):
 *   recognize({ acceptedAnswers, language, listenMs, level })
 *     → Promise<{ heard, confidence, score, status }>
 *   cancel() → resolves pending call with { status: 'no_response' }
 *
 * Design notes (per Phase 1–2 plan):
 *   - Uses `whisper.rn` (whisper.cpp) offline on-device — zero audio files saved,
 *     logged, or uploaded (FR-10, BR-20, SEC-1).
 *   - Forces `language` ('en' or 'ur') instead of auto-detect, and passes
 *     `acceptedAnswers` as the Whisper `prompt` to bias short words & Urdu.
 *   - Supports optional `level` (1/2/3) from Sound Imitation (BR-16) using
 *     `scoreImitation()` and `imitationPassThreshold()`, or `scoreClarity()`
 *     for word games (BR-23).
 */

import { GAME, LEVELS, SPEECH } from '../../utils/constants';
import { requestMicrophone } from '../../utils/permissions';
import { imitationPassThreshold, scoreClarity, scoreImitation } from './ClarityScorer';

/** Whisper GGML multilingual model options for Android APK bundling. */
export const WHISPER_MODELS = {
  TINY_QUANTIZED: { id: 'ggml-tiny-q5_1.bin', approxMb: 31, multilingual: true },
  TINY:           { id: 'ggml-tiny.bin',      approxMb: 75, multilingual: true },
};

const NO_RESPONSE = { heard: null, confidence: 0, score: 0, status: 'no_response' };

/** Pick the best score across all accepted answers for word games. */
function bestWordScore(transcript, acceptedAnswers) {
  let best = 0;
  for (const ans of acceptedAnswers) {
    const { score } = scoreClarity(transcript, ans);
    if (score > best) best = score;
    if (best === 100) break;
  }
  return best;
}

/** Map a Whisper transcription result through README §Status rule. */
export function evaluateTranscript({ heard, confidence, acceptedAnswers = [], level } = {}) {
  const cleanHeard = typeof heard === 'string' ? heard.trim() : '';
  if (!cleanHeard) return { ...NO_RESPONSE };

  const conf = typeof confidence === 'number' ? confidence : 0.85;
  if (conf < SPEECH.CONFIDENCE_MIN) {
    return { heard: cleanHeard, confidence: conf, score: 0, status: 'inconclusive' };
  }

  const useImitation = LEVELS.includes(level);
  const passThreshold = useImitation ? imitationPassThreshold(level) : SPEECH.SCORE_PASS;
  const score = useImitation
    ? scoreImitation(cleanHeard, acceptedAnswers, level).score
    : bestWordScore(cleanHeard, acceptedAnswers);

  return {
    heard: cleanHeard,
    confidence: conf,
    score,
    status: score >= passThreshold ? 'recognized' : 'incorrect',
  };
}

/**
 * Create a Whisper-backed speech recogniser.
 * Inject `whisperContext` (from `initWhisper({ filePath })`) for production or tests.
 *
 * @param {object}   [deps]
 * @param {Function} [deps.getContext]        - async () => whisperContext (with `transcribeRealtime`)
 * @param {Function} [deps.checkMicrophone]   - async () => 'granted'|'denied'|'blocked'
 */
export function createWhisperRecognizer({ getContext, checkMicrophone = requestMicrophone } = {}) {
  let activeStop = null;
  let pendingResolve = null;
  let micGranted = null;

  function resolvePending(result) {
    const stop = activeStop;
    const resolve = pendingResolve;
    activeStop = null;
    pendingResolve = null;
    if (stop) {
      try {
        stop();
      } catch (_) {
        // Ignore cleanup errors from native audio capture
      }
    }
    if (resolve) resolve(result);
  }

  /** Stop listening immediately and resolve any pending recognize() as no_response. */
  function cancel() {
    resolvePending({ ...NO_RESPONSE });
  }

  /**
   * Listen on-device via Whisper for up to `listenMs` and score against `acceptedAnswers`.
   */
  function recognize({ acceptedAnswers = [], language = 'en', listenMs = GAME.LISTEN_MS, level } = {}) {
    cancel();

    if (micGranted === false || typeof getContext !== 'function') {
      return Promise.resolve({ ...NO_RESPONSE });
    }

    const forcedLang = language === 'ur' ? 'ur' : 'en';
    const promptHint = acceptedAnswers.filter(Boolean).join(', ');

    return new Promise((resolve) => {
      let settled = false;
      let timer = null;

      const finish = (result) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        if (pendingResolve === finish) {
          pendingResolve = null;
          activeStop = null;
        }
        resolve(result);
      };

      pendingResolve = finish;

      (async () => {
        if (micGranted === null) {
          try {
            micGranted = (await checkMicrophone()) === 'granted';
          } catch (_) {
            micGranted = false;
          }
        }
        if (!micGranted || settled) {
          finish({ ...NO_RESPONSE });
          return;
        }

        try {
          const ctx = await getContext();
          if (!ctx || settled) {
            finish({ ...NO_RESPONSE });
            return;
          }

          let latestHeard = '';
          let latestConfidence = 0.85;

          const { stop, subscribe } = await ctx.transcribeRealtime({
            language: forcedLang,
            prompt: promptHint,
            maxLen: 1,
            realtimeAudioSec: Math.ceil(listenMs / 1000),
            audioOutputPath: undefined, // BR-20: RAM only, never write audio to disk
          });

          activeStop = stop;
          if (settled) {
            try { stop(); } catch (_) { /* ignore */ }
            return;
          }

          timer = setTimeout(() => {
            try { stop(); } catch (_) { /* ignore */ }
            finish(
              evaluateTranscript({
                heard: latestHeard,
                confidence: latestConfidence,
                acceptedAnswers,
                level,
              }),
            );
          }, listenMs);

          subscribe((evt) => {
            if (settled) return;
            const text = evt?.data?.result?.trim() ?? '';
            if (text) {
              latestHeard = text;
              if (typeof evt?.data?.confidence === 'number') {
                latestConfidence = evt.data.confidence;
              }
            }
            if (!evt?.isCapturing && latestHeard) {
              finish(
                evaluateTranscript({
                  heard: latestHeard,
                  confidence: latestConfidence,
                  acceptedAnswers,
                  level,
                }),
              );
            }
          });
        } catch (_) {
          finish({ ...NO_RESPONSE });
        }
      })();
    });
  }

  return { recognize, cancel };
}
