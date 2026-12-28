/**
 * M04 — Speech AI: public entry point
 *
 * Exports `speechRecognizer` — the single object all games import.
 * Jest swaps the native adapter for a scripted recogniser in test-utils.
 *
 * Contract:
 *   speechRecognizer.recognize({ childId, acceptedAnswers, language, listenMs, onPhase?, onSpeechEnd?, measureResponse? })
 *     onPhase('listening') when the mic opens, onPhase('processing') once capture stops.
 *     onSpeechEnd(ms) reports the estimated speech endpoint on the performance.now() clock.
 *     → Promise<{ heard, confidence, score, status, error?, responseMs? }>
 *     Check error first. A technical failure has score null and must not cost an attempt.
 *
 *   speechRecognizer.cancel()   // resolves pending call with no_response
 *
 * Status values: 'recognized' | 'partial' | 'incorrect' | 'inconclusive' | 'no_response'
 * Score:         0–100 for judged speech. Silence and inconclusive input have null scores.
 *
 * Privacy (BR-20, SEC-1): the engine records into memory only, runs fully
 * on-device and never saves, logs or uploads audio.
 */

export { appRecognizer as speechRecognizer } from './appRecognizer';
