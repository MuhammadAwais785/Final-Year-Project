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
 *   - whisper.rn 0.7.4 has no realtime API, so we record PCM in memory and transcribe the
 *     whole clip once with `transcribeData` (proven on device, ~3.4 s for the tiny-q5_1 model
 *     with a 6 s clip). The recording ends at end-of-speech: about 800 ms of quiet after the
 *     child has spoken (SPEECH_AUDIO.END_SILENCE_MS), so a short answer does not wait out the
 *     whole window. `listenMs` is the hard cap: the recording always ends by then.
 *   - Supports optional `level` (1/2/3) from Sound Imitation (BR-16) using
 *     `scoreImitation()` and `imitationPassThreshold()`, or `scoreClarity()`
 *     for word games (BR-23).
 */

import { GAME, LEVELS, SPEECH, SPEECH_AUDIO } from '../../utils/constants';
import { requestMicrophone } from '../../utils/permissions';
import { computeAudioStats, concatChunks, base64ToBytes, createEndOfSpeech, trimToVoiced, SAMPLE_RATE } from './audioPcm';
import { imitationPassThreshold, scoreClarity, scoreImitation } from './ClarityScorer';
import { cleanTranscript, isNoiseOnly } from './transcript';

/** Whisper GGML multilingual model options for Android APK bundling. */
export const WHISPER_MODELS = {
  TINY_QUANTIZED: { id: 'ggml-tiny-q5_1.bin', approxMb: 31, multilingual: true },
  TINY:           { id: 'ggml-tiny.bin',      approxMb: 75, multilingual: true },
};

const NO_RESPONSE = { heard: null, confidence: 0, score: 0, status: 'no_response' };

const ARABIC = /[\u0600-\u06FF]/;
/** Whisper prompt in the target script only: a Latin word in an Urdu prompt invites Latin output. */
export function promptFor(acceptedAnswers, language) {
  const urdu = language === 'ur';
  return acceptedAnswers.filter((a) => a && ARABIC.test(a) === urdu).join(', ');
}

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

/**
 * Fallback acoustic check for Level 1 single sounds ("aa", "ee", "آ", "ای")
 * when speech-to-text drops a pure vowel. Rewards clear voiced duration + loudness
 * without ever saving or uploading audio (BR-16, BR-20).
 *
 * @param {object} [stats]
 * @param {number} [stats.durationMs=0] - voiced segment length in ms
 * @param {number} [stats.avgRms=0]     - normalised loudness (0–1)
 * @param {number} [level]
 * @returns {number} 0–100 score
 */
export function scoreVoiceEnergy({ durationMs = 0, avgRms = 0, level } = {}) {
  if (level !== 1) return 0;
  if (durationMs < 220 || avgRms < SPEECH_AUDIO.ENERGY_MIN_RMS) return 0;
  // Clear sustained vowel sound passes Level 1 threshold (PHONEME_PASS = 40)
  return durationMs >= 450 && avgRms >= SPEECH_AUDIO.ENERGY_GOOD_RMS ? 55 : 45;
}

/**
 * Map a Whisper transcription result through README §Status rule.
 * Uses Level 1 voice-energy fallback only when transcript is empty at Level 1.
 */
export function evaluateTranscript({ heard, confidence, acceptedAnswers = [], level, audioStats } = {}) {
  const cleanHeard = typeof heard === 'string' ? heard.trim() : '';
  const useImitation = LEVELS.includes(level);
  const passThreshold = useImitation ? imitationPassThreshold(level) : SPEECH.SCORE_PASS;

  if (!cleanHeard) {
    const energyScore = scoreVoiceEnergy({ ...audioStats, level });
    if (energyScore >= passThreshold) {
      return {
        heard: null, // no transcript: matched by voice energy only, so the "I heard" card stays hidden
        confidence: 0.72,
        score: energyScore,
        status: 'recognized',
      };
    }
    return { ...NO_RESPONSE };
  }

  const conf = typeof confidence === 'number' ? confidence : 0.85;
  if (conf < SPEECH.CONFIDENCE_MIN) {
    return { heard: cleanHeard, confidence: conf, score: 0, status: 'inconclusive' };
  }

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
 * Create a lazy singleton loader around `whisper.rn`'s `initWhisper()`.
 * Ensures the GGML model is loaded once and failed loads can be retried cleanly.
 */
export function createLazyWhisperContext({ initWhisper, modelAsset } = {}) {
  let contextPromise = null;

  return async function getContext() {
    if (typeof initWhisper !== 'function' || !modelAsset) return null;
    if (!contextPromise) {
      contextPromise = Promise.resolve()
        .then(() => initWhisper({ filePath: modelAsset }))
        .catch((err) => {
          contextPromise = null;
          throw err;
        });
    }
    return contextPromise;
  };
}

// Four threads is the sweet spot on mid-range phones; more only adds contention.
const MAX_THREADS = 4;

/** Encoder context for a clip: ~50 per second, capped at 1500 (30 s); short clips transcribe much faster. */
export function audioCtxFor(seconds) {
  return Math.min(1500, Math.max(SPEECH_AUDIO.MIN_AUDIO_CTX, Math.ceil(seconds * 50) + SPEECH_AUDIO.AUDIO_CTX_MARGIN));
}

/**
 * Confidence rule. whisper.rn gives no per-word probability, so we derive it from the audio:
 *  - 0.85 for a normal non-empty transcript;
 *  - 0.5 (below SPEECH.CONFIDENCE_MIN, so "inconclusive") when the text is suspiciously out of
 *    proportion with the audio: under 200 ms of voice (Whisper tends to invent words from a click),
 *    or 1.5 s+ of voice that produced a single character (not for Level 1, where one long "aa" is normal).
 */
export function transcriptConfidence(text, { durationMs = 0 } = {}, level) {
  // Level 1 sounds are short by nature ("آہ" in under 200 ms): never low-confidence (BR-16).
  if (level === 1) return 0.85;
  if (durationMs < 200) return 0.5;
  if (level !== 1 && durationMs >= 1500 && text.replace(/\s/g, '').length < 2) return 0.5;
  return 0.85;
}

/** Turn a finished recording + raw Whisper text into a contract result. */
export function resultFromRecording({ raw, stats, acceptedAnswers, level }) {
  const text = cleanTranscript(raw);
  if (!text) {
    // Level 1 sounds: Whisper often drops a pure vowel, so judge by loudness and length (BR-16).
    const fallback = evaluateTranscript({ heard: '', acceptedAnswers, level, audioStats: stats });
    if (fallback.status === 'recognized') return fallback;
    // Noise-only transcript with enough voiced audio = child spoke but Whisper could not tell.
    if (isNoiseOnly(raw) && stats.durationMs >= SPEECH_AUDIO.NOISE_VOICED_MS) {
      return { heard: null, confidence: 0.3, score: 0, status: 'inconclusive' };
    }
    return { ...NO_RESPONSE };
  }
  return evaluateTranscript({
    heard: text,
    confidence: transcriptConfidence(text, stats, level),
    acceptedAnswers,
    level,
    audioStats: stats,
  });
}

/**
 * Create a Whisper-backed speech recogniser (FR-11, FR-12).
 *
 * @param {object}   deps
 * @param {Function} deps.getContext   - async () => whisper context (with `transcribeData`)
 * @param {object}   deps.audioStream  - { start(onChunk(base64)), stop() } 16 kHz mono 16-bit PCM
 * @param {Function} [deps.checkMicrophone] - async () => 'granted'|'denied'|'blocked'
 * @param {Function} [deps.setTimeout] / [deps.clearTimeout]
 */
export function createWhisperRecognizer({
  getContext,
  audioStream,
  checkMicrophone = requestMicrophone,
  setTimeout: setTimer = setTimeout,
  clearTimeout: clearTimer = clearTimeout,
} = {}) {
  let current = null; // the one running recognize() call

  /** Stop listening and transcribing now; the pending recognize() resolves as no_response. */
  function cancel() {
    if (current) current.abort();
  }

  function recognize({ acceptedAnswers = [], language = 'en', listenMs = GAME.LISTEN_MS, level } = {}) {
    cancel(); // one listen at a time

    return new Promise((resolve) => {
      const run = { done: false, chunks: [], timer: null, wake: null, streaming: false, job: null };
      current = run;

      const stopStream = () => {
        if (!run.streaming) return Promise.resolve();
        run.streaming = false;
        try {
          return Promise.resolve(audioStream.stop()).catch(() => {});
        } catch (_) {
          return Promise.resolve(); // native capture already stopped
        }
      };

      // Single exit: guards against double resolve and always releases the mic and the model job.
      const finish = (result) => {
        if (run.done) return;
        run.done = true;
        if (run.timer) clearTimer(run.timer);
        stopStream();
        if (run.job && !run.jobSettled) {
          try {
            Promise.resolve(run.job.stop()).catch(() => {});
          } catch (_) {
            // job already finished
          }
        }
        run.chunks.length = 0; // BR-20: drop audio as soon as we are done
        if (run.wake) run.wake();
        if (current === run) current = null;
        resolve(result);
      };
      run.abort = () => finish({ ...NO_RESPONSE });

      (async () => {
        if ((await checkMicrophone()) !== 'granted' || run.done) return finish({ ...NO_RESPONSE });
        const ctx = typeof getContext === 'function' ? await getContext() : null;
        if (!ctx || run.done) return finish({ ...NO_RESPONSE });

        // Record into memory only (BR-20, SEC-1): nothing is written to disk.
        // The recording ends at end-of-speech, or at listenMs (the hard cap), whichever comes first.
        const ended = new Promise((wake) => { run.wake = wake; });
        run.timer = setTimer(() => run.wake(), listenMs);
        const endOfSpeech = createEndOfSpeech({
          voicedRms: SPEECH_AUDIO.VOICED_RMS,
          startFrames: SPEECH_AUDIO.START_FRAMES,
          minSpeechMs: SPEECH_AUDIO.MIN_SPEECH_MS,
          endSilenceMs: SPEECH_AUDIO.END_SILENCE_MS,
        });
        run.streaming = true;
        await audioStream.start((b64) => {
          if (run.done) return;
          const bytes = base64ToBytes(b64);
          run.chunks.push(bytes);
          if (endOfSpeech(bytes)) run.wake();
        });
        if (run.done) {
          // Cancelled while the recorder was starting: stop it now that it is up.
          try { audioStream.stop(); } catch (_) { /* already stopped */ }
          return undefined;
        }
        await ended;
        if (run.done) return undefined;
        await stopStream();

        let pcm = concatChunks(run.chunks);
        run.chunks.length = 0;
        const stats = computeAudioStats(pcm);
        // Silence or a click (BR-22: do not guess): skip the model entirely (saves ~3 s and avoids invented words).
        if (stats.durationMs < SPEECH_AUDIO.MIN_VOICED_MS || stats.peakRms < SPEECH_AUDIO.MIN_PEAK_RMS) {
          return finish({ ...NO_RESPONSE });
        }

        // Transcribe only the voiced span (+ padding): the model cost grows with clip length.
        pcm = trimToVoiced(pcm);
        run.job = ctx.transcribeData(pcm.buffer, {
          language: language === 'ur' ? 'ur' : 'en',
          prompt: promptFor(acceptedAnswers, language),
          maxLen: 0,
          maxThreads: MAX_THREADS,
          audioCtx: audioCtxFor(pcm.length / 2 / SAMPLE_RATE),
          temperatureInc: 0, // no fallback re-decoding
        });
        run.job.promise.then(() => { run.jobSettled = true; }, () => { run.jobSettled = true; });
        pcm = null;
        const res = await run.job.promise;
        if (run.done) return undefined;
        return finish(resultFromRecording({ raw: res?.result, stats, acceptedAnswers, level }));
      })().catch(() => finish({ ...NO_RESPONSE }));
    });
  }

  return { recognize, cancel };
}
