/**
 * M04 — Speech AI: public entry point
 *
 * Exports `speechRecognizer` — the single object all games import.
 * In the app it is the on-device Whisper recogniser (FR-11, FR-12). The mock stays
 * available as `mockSpeechRecognizer` (dev gallery); Jest swaps appRecognizer for it.
 *
 * Contract:
 *   speechRecognizer.recognize({ childId, acceptedAnswers, language, listenMs, onPhase? })
 *     onPhase('listening') when the mic opens, onPhase('processing') once capture stops.
 *     → Promise<{ heard, confidence, score, status }>
 *
 *   speechRecognizer.cancel()   // resolves pending call with no_response
 *
 * Status values: 'recognized' | 'incorrect' | 'inconclusive' | 'no_response'
 * Score:         0–100  (≥ 60 = pass, threshold in constants.js)
 *
 * Privacy (BR-20, SEC-1): the engine records into memory only, runs fully
 * on-device and never saves, logs or uploads audio.
 */

export { appRecognizer as speechRecognizer } from './appRecognizer';
export { speechRecognizer as mockSpeechRecognizer } from './mockRecognizer';
export { scoreClarity, scoreImitation, imitationPassThreshold } from './ClarityScorer';
export {
  createWhisperRecognizer,
  createLazyWhisperContext,
  createLanguageContexts,
  evaluateTranscript,
  resultFromRecording,
  transcriptConfidence,
  scoreVoiceEnergy,
  WHISPER_MODELS,
} from './whisperEngine';
export { runWhisperSmokeCheck, SMOKE_PROMPTS, MAX_LATENCY_MS } from './whisperSmokeTest';
