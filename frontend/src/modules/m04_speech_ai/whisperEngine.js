/**
 * On-device Whisper for games and baseline screening (FR-10 to FR-13).
 * Every listen runs with the active child's consent. Technical failures
 * include a safe error code and must never be submitted as answers.
 * Audio stays in memory. Playback, retries and navigation belong to the caller.
 */

import { GAME, SPEECH_AUDIO } from '../../utils/constants';
import { checkChildMicrophone } from '../m01_onboarding/microphoneAccess';
import { computeAudioStats, trimToVoiced } from './audioPcm';
import { createSpeechCapture } from './speechCapture';
import { evaluateTranscript, INCONCLUSIVE, NO_RESPONSE } from './speechResult';

/**
 * BR-21. Only the profile selects the model. Unsupported languages fail
 * before the microphone opens instead of falling back to another language.
 */
const supportedLanguage = (language) => language === 'ur' || language === 'en';

// Only these codes can cross the UI boundary. Never expose native exception text.
function permissionError(reason) {
  if (reason === 'consentNeeded' || reason === 'readFailed') return reason;
  return 'phoneBlocked';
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

/**
 * One model per language: each is trained for its own language only, so they must never be swapped.
 * Each loads on first use; a child's session normally needs just one.
 * @param {{ en: *, ur: * }} modelAssets
 * @returns {(language: string) => Promise<object|null>}
 */
export function createLanguageContexts({ initWhisper, modelAssets }) {
  const en = createLazyWhisperContext({ initWhisper, modelAsset: modelAssets.en });
  const ur = createLazyWhisperContext({ initWhisper, modelAsset: modelAssets.ur });
  return (language) => {
    if (!supportedLanguage(language)) return null;
    return language === 'ur' ? ur() : en();
  };
}

/**
 * Create a Whisper-backed speech recogniser (FR-11, FR-12).
 *
 * @param {object}   deps
 * @param {Function} deps.getContext   - async (language) => whisper context (with `transcribeData`)
 * @param {object}   deps.audioStream  - { start(onChunk), stop(onChunk) } 16 kHz mono 16-bit PCM
 * @param {Function} [deps.checkMicrophone] - async (childId) => 'granted' or a reason for denial
 * @param {Function} [deps.setTimeout] / [deps.clearTimeout] - listening window only
 */
export function createWhisperRecognizer({
  getContext,
  audioStream,
  checkMicrophone = checkChildMicrophone,
  setTimeout: setTimer = setTimeout,
  clearTimeout: clearTimer = clearTimeout,
  clock = () => global.performance.now(),
} = {}) {
  let current = null;
  // One native model per language. A stop request can return before it is idle.
  const jobs = new Map();

  function trackJob(language, promise) {
    const release = () => { jobs.delete(language); };
    jobs.set(language, promise.then(release, release));
  }

  function cancel() {
    current?.abort();
  }

  function recognize({ acceptedAnswers = [], language = 'en', listenMs = GAME.LISTEN_MS, level, childId,
    screening = false, measureResponse = false, onPhase, onSpeechEnd, policy } = {}) {
    cancel();
    if (!supportedLanguage(language) || (policy && policy.language !== language)) {
      return Promise.resolve({ ...INCONCLUSIVE, error: 'engine' });
    }
    const run = { capture: null, job: null, timer: null };
    current = run;
    const live = () => current === run;
    let resolveResult;
    const completed = new Promise((resolve) => { resolveResult = resolve; });
    // A native promise can outlive this game. Free its waiting turn on exit or timeout.
    const waitFor = (work) => Promise.race([work, completed]);

    function finish(result) {
      if (!live()) return;
      current = null;
      if (run.timer !== null) clearTimeout(run.timer);
      run.capture?.cancel();
      if (run.job) {
        try {
          Promise.resolve(run.job.stop()).catch(() => {});
        } catch {
          // The native job may already be closed.
        }
      }
      resolveResult(result);
    }

    run.abort = () => finish({ ...NO_RESPONSE });
    const fail = (error) => finish({ ...INCONCLUSIVE, error });
    const micError = screening ? 'engine' : 'microphone';
    function arm(ms, error) {
      if (run.timer !== null) clearTimeout(run.timer);
      run.timer = setTimeout(() => fail(error), ms);
    }

    async function listen() {
      arm(SPEECH_AUDIO.SETUP_TIMEOUT_MS, 'readFailed');
      let permission;
      try {
        permission = await waitFor(checkMicrophone(childId));
      } catch {
        return fail('readFailed');
      }
      if (!live()) return;
      if (permission !== 'granted') return fail(permissionError(permission));

      arm(SPEECH_AUDIO.SETUP_TIMEOUT_MS, 'engine');
      const ctx = await waitFor(getContext(language));
      if (!live()) return;
      if (typeof ctx?.transcribeData !== 'function') return fail('engine');
      const previous = jobs.get(language);
      if (previous) {
        // Wait before collecting another child's audio. A stuck job must
        // never block the interface or allow overlapping transcriptions.
        arm(SPEECH_AUDIO.JOB_WAIT_MS, 'engine');
        await waitFor(previous);
        if (!live()) return;
      }

      arm(listenMs + SPEECH_AUDIO.MIC_GRACE_MS, micError);
      run.capture = createSpeechCapture({
        audioStream, listenMs, onPhase, setTimer, clearTimer, clock: onSpeechEnd ? clock : undefined,
      });
      let recording = await waitFor(run.capture.record()).catch(() => null);
      if (!live()) return;
      if (!recording) return fail(micError);
      const { responseMs } = recording;
      const stats = computeAudioStats(recording.pcm);
      onPhase?.('processing');
      if (!live()) return;
      if (stats.durationMs < SPEECH_AUDIO.MIN_VOICED_MS || stats.peakRms < SPEECH_AUDIO.MIN_PEAK_RMS) {
        return finish({ ...NO_RESPONSE });
      }

      // Include trailing quiet time, native stop and decoding in the delay.
      // Chunk arrival approximates the end of the untrimmed PCM stream.
      if (onSpeechEnd && Number.isFinite(recording.lastChunkAt) && stats.lastVoicedMs !== null) {
        onSpeechEnd(recording.lastChunkAt - (stats.totalMs - stats.lastVoicedMs));
        if (!live()) return;
      }
      arm(SPEECH_AUDIO.TRANSCRIBE_TIMEOUT_MS, 'engine');
      run.job = ctx.transcribeData(trimToVoiced(recording.pcm, { stats }).buffer, {
        // Expected answers are used only after decoding, including for short sounds.
        language,
        maxLen: 0,
        maxThreads: MAX_THREADS,
        temperatureInc: 0,
      });
      recording = null;
      trackJob(language, run.job.promise);
      let res;
      try {
        res = await waitFor(run.job.promise);
      } finally {
        run.job = null;
      }
      if (!live()) return;
      if (res?.isAborted || typeof res?.result !== 'string') return fail('engine');
      const result = evaluateTranscript({ heard: res.result, audioStats: stats, acceptedAnswers, level, language, policy });
      return finish(screening || measureResponse ? { ...result, responseMs } : result);
    }

    listen().catch(() => fail('engine'));
    return completed;
  }

  return { recognize, cancel, bufferedChunks: () => current?.capture?.bufferedChunks() ?? 0 };
}
