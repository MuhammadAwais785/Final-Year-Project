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
 *   - Forces `language` ('en' or 'ur') instead of auto-detect. Only single sounds and syllables
 *     pass `acceptedAnswers` as the Whisper `prompt`; words never do, so a near miss is not corrected.
 *   - whisper.rn 0.7.4 has no realtime API, so we record PCM in memory and transcribe the
 *     whole clip once with `transcribeData` (proven on device, ~3.4 s for the tiny-q5_1 model
 *     with a 6 s clip). The recording ends at end-of-speech: about 800 ms of quiet after the
 *     child has spoken (SPEECH_AUDIO.END_SILENCE_MS), so a short answer does not wait out the
 *     whole window. `listenMs` is the hard cap: the recording always ends by then.
 *   - Engine failures (mic denied, model load or transcribe error) resolve as 'inconclusive', never
 *     'no_response': the child did not miss, so nothing counts against them (BR-22).
 *   - Supports optional `level` (1/2/3) from Sound Imitation (BR-16) using
 *     `scoreImitation()` and `imitationPassThreshold()`, or `scoreClarity()`
 *     for word games (BR-23).
 */

import { GAME, LEVELS, SPEECH, SPEECH_AUDIO } from '../../utils/constants';
import { checkChildMicrophone } from '../m01_onboarding/microphoneAccess';
import { computeAudioStats, concatChunks, base64ToBytes, createEndOfSpeech, trimToVoiced } from './audioPcm';
import { imitationPassThreshold, scoreClarity, scoreImitation } from './ClarityScorer';
import { cleanTranscript, isNoiseOnly } from './transcript';

/** The bundled Whisper models, one per language. */
export const WHISPER_MODELS = {
  en: { id: 'ggml-tiny-en-q5_1.bin', approxMb: 31 },
  ur: { id: 'ggml-tiny-ur-q5_1.bin', approxMb: 31 },
};

/**
 * In the game, single sounds and syllables (Sound Imitation levels 1-2) use the English model:
 * the Urdu model knows whole words only, and "ma" or "ba-ba" sound the same in both languages. The Urdu items
 * also accept Roman spellings ("ma"), so the English text can still be scored.
 */
export const modelLanguage = (language, level) => (language === 'ur' && !(level === 1 || level === 2) ? 'ur' : 'en');

const NO_RESPONSE = { heard: null, confidence: 0, score: 0, status: 'no_response' };
// The engine failed (not the child): try again, never a miss (BR-22).
const INCONCLUSIVE = { heard: null, confidence: 0, score: 0, status: 'inconclusive' };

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
  // Only a SUSTAINED voiced sound counts: a short click or cough must not pass (BR-22).
  if (durationMs < SPEECH_AUDIO.ENERGY_MIN_MS || avgRms < SPEECH_AUDIO.ENERGY_MIN_RMS) return 0;
  // Clear sustained vowel sound passes Level 1 threshold (PHONEME_PASS = 40)
  return avgRms >= SPEECH_AUDIO.ENERGY_GOOD_RMS ? 55 : 45;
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

/** Turn a finished recording + raw Whisper text into a contract result. */
export function resultFromRecording({ raw, stats, acceptedAnswers, level }) {
  const text = cleanTranscript(raw);
  if (!text) {
    // "*cough*", "[BLANK_AUDIO]", "(music)": Whisper heard a non-speech sound, so the voice-energy
    // fallback must NOT turn it into a pass. Voiced audio = child spoke but Whisper could not tell.
    if (isNoiseOnly(raw)) {
      return stats.durationMs >= SPEECH_AUDIO.NOISE_VOICED_MS
        ? { heard: null, confidence: 0.3, score: 0, status: 'inconclusive' }
        : { ...NO_RESPONSE };
    }
    // Truly empty transcript at Level 1: Whisper often drops a pure vowel, so judge by loudness and length (BR-16).
    const fallback = evaluateTranscript({ heard: '', acceptedAnswers, level, audioStats: stats });
    return fallback.status === 'recognized' ? fallback : { ...NO_RESPONSE };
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
 * One model per language: each is trained for its own language only, so they must never be swapped.
 * Each loads on first use; a child's session normally needs just one.
 * @param {{ en: *, ur: * }} modelAssets
 * @returns {(language: string) => Promise<object|null>}
 */
export function createLanguageContexts({ initWhisper, modelAssets }) {
  const en = createLazyWhisperContext({ initWhisper, modelAsset: modelAssets.en });
  const ur = createLazyWhisperContext({ initWhisper, modelAsset: modelAssets.ur });
  return (language) => (language === 'ur' ? ur() : en());
}

/**
 * Create a Whisper-backed speech recogniser (FR-11, FR-12).
 *
 * @param {object}   deps
 * @param {Function} deps.getContext   - async (language) => whisper context (with `transcribeData`)
 * @param {object}   deps.audioStream  - { start(onChunk(base64)), stop() } 16 kHz mono 16-bit PCM
 * @param {Function} [deps.checkMicrophone] - async (childId) => 'granted' or a reason for denial
 * @param {Function} [deps.setTimeout] / [deps.clearTimeout]
 */
export function createWhisperRecognizer({
  getContext,
  audioStream,
  checkMicrophone = checkChildMicrophone,
  setTimeout: setTimer = setTimeout,
  clearTimeout: clearTimer = clearTimeout,
} = {}) {
  let current = null; // the one running recognize() call
  let lastChunks = null; // the newest run's chunk list, kept only so tests can see it is emptied (BR-20)
  // Settles when the newest model job has ended: a new transcribeData must wait for it, or whisper.rn
  // throws "Context is already transcribing" after a cancel.
  let jobTail = Promise.resolve();

  /** Stop listening and transcribing now; the pending recognize() resolves as no_response. */
  function cancel() {
    if (current) current.abort();
  }

  function recognize({ acceptedAnswers = [], language = 'en', listenMs = GAME.LISTEN_MS, level, childId,
    screening = false, onPhase } = {}) {
    cancel(); // one listen at a time
    // Baseline measurements use the profile model for every section (BR-21).
    const listenIn = modelLanguage(language, screening ? undefined : level);

    return new Promise((resolve) => {
      const run = { done: false, chunks: [], timer: null, wake: null, streaming: false, job: null };
      current = run;
      lastChunks = run.chunks;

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
      const failed = (reason) => finish(screening ? { ...INCONCLUSIVE, error: reason } : { ...INCONCLUSIVE });

      (async () => {
        const mic = await checkMicrophone(childId);
        if (run.done) return undefined;
        if (mic !== 'granted') return failed(mic);
        const ctx = typeof getContext === 'function' ? await getContext(listenIn) : null;
        if (run.done) return undefined;
        if (!ctx) return failed('engine');

        // Record into memory only (BR-20, SEC-1): nothing is written to disk.
        // The recording ends at end-of-speech, or at listenMs (the hard cap), whichever comes first.
        const ended = new Promise((wake) => { run.wake = wake; });
        let responseMs = null;
        const endOfSpeech = createEndOfSpeech({
          onSpeechStart: (ms) => { responseMs = Math.min(ms, listenMs); },
          voicedRms: SPEECH_AUDIO.VOICED_RMS,
          startFrames: SPEECH_AUDIO.START_FRAMES,
          minSpeechMs: SPEECH_AUDIO.MIN_SPEECH_MS,
          endSilenceMs: SPEECH_AUDIO.END_SILENCE_MS,
        });
        run.streaming = true;
        await audioStream.start((b64) => {
          if (run.done || !run.streaming) return; // late chunk after stop: drop it (BR-20)
          const bytes = base64ToBytes(b64);
          run.chunks.push(bytes);
          if (endOfSpeech(bytes)) run.wake();
        });
        if (run.done) {
          // Cancelled while the recorder was starting: stop it now that it is up.
          try { audioStream.stop(); } catch (_) { /* already stopped */ }
          return undefined;
        }
        // The cap counts from when the recorder is really running, not from before it started.
        onPhase?.('listening');
        run.timer = setTimer(() => run.wake(), listenMs);
        await ended;
        if (run.done) return undefined;
        await stopStream();
        if (run.done) return undefined;
        onPhase?.('processing');

        let pcm = concatChunks(run.chunks);
        run.chunks.length = 0;
        if (screening && !pcm.length) return failed('engine');
        const stats = computeAudioStats(pcm);
        // Silence or a click (BR-22: do not guess): skip the model entirely (saves ~3 s and avoids invented words).
        if (stats.durationMs < SPEECH_AUDIO.MIN_VOICED_MS || stats.peakRms < SPEECH_AUDIO.MIN_PEAK_RMS) {
          return finish({ ...NO_RESPONSE });
        }

        // Transcribe only the voiced span (+ padding): the model cost grows with clip length.
        pcm = trimToVoiced(pcm);
        await waitForPreviousJob();
        if (run.done) return undefined;
        run.job = ctx.transcribeData(pcm.buffer, {
          language: listenIn,
          // Words get no prompt: told the answer, the model writes it even for a near miss ("eelow" → "yellow").
          ...(!screening && (level === 1 || level === 2) ? { prompt: promptFor(acceptedAnswers, listenIn) } : {}),
          maxLen: 0,
          maxThreads: MAX_THREADS,
          temperatureInc: 0, // no fallback re-decoding
        });
        const settled = run.job.promise.then(() => { run.jobSettled = true; }, () => { run.jobSettled = true; });
        jobTail = settled;
        pcm = null;
        const res = await run.job.promise;
        if (run.done) return undefined;
        const result = resultFromRecording({ raw: res?.result, stats, acceptedAnswers, level });
        if (!screening) return finish(result);
        // Loudness alone cannot establish which sound was said in a screening.
        if (result.status === 'recognized' && !result.heard) return finish({ ...INCONCLUSIVE });
        return finish({ ...result, responseMs });
      })().catch(() => failed('engine'));
    });
  }

  /** Wait for the previous model job to end, but never longer than JOB_WAIT_MS (a stuck job must not block play). */
  function waitForPreviousJob() {
    let timer = null;
    const cap = new Promise((resolve) => { timer = setTimer(resolve, SPEECH_AUDIO.JOB_WAIT_MS); });
    return Promise.race([jobTail, cap]).then(() => { if (timer) clearTimer(timer); });
  }

  /** Number of PCM chunks still held in memory by the newest run (0 once it has ended, BR-20). */
  const bufferedChunks = () => (lastChunks ? lastChunks.length : 0);

  return { recognize, cancel, bufferedChunks };
}
