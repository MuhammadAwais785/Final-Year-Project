# Chapter 6 — AI Test Plan & Architecture Notes (M-04 to M-07)

**Owner:** Abdullah (AI Lead) · **Modules:** M-04 Speech AI, M-05 Vision AI, M-06 Difficulty, M-07 Break Trigger

## 1. Architecture & Privacy Design

- **Speech (M-04):** `whisper.rn` (`whisper.cpp`) offline engine. Audio stays in RAM only (PCM streamed into memory, `wavFile: ''`), never written to disk, logged, or uploaded (FR-10, BR-20, SEC-1).
  - Urdu mode forces `language: 'ur'` and passes `acceptedAnswers` as the Whisper `prompt` bias.
  - Bundled models: `ggml-tiny-en-q5_1.bin` and `ggml-tiny-ur-q5_1.bin` (~31 MB each), one per language.
  - Fallback for Level 1 single vowels (`آ`, `ای`, `aa`, `ee`): `scoreVoiceEnergy()` checks voiced duration and RMS energy when STT omits pure vowels.
  - Fallback if `whisper.rn` fails RN 0.88 build: Android on-device `SpeechRecognizer` behind the same `m04_speech_ai/index.js` contract.
- **Vision (M-05):** `react-native-vision-camera` (front camera) + ML Kit Face Detection at 2–5 fps (`250 ms` = 4 fps).
  - Uses `facePresent`, `smilingProbability`, `leftEyeOpenProbability`, `rightEyeOpenProbability`, `headEulerAngleX/Y/Z` (no frown).
  - Frames are dropped immediately after deriving `0–1` indicators (BR-25). Gated by `loadConsent(childId)` (`cameraAllowed` & `derivedSyncAllowed`, BR-24).

## 2. Chapter 6 AI Test Cases

| Case ID | Module | Test Scenario | Expected Outcome | Automated Unit Status | Real Device Result (Phone) |
|---|---|---|---|---|---|
| TD-07 | M-04 | Silence within `listenMs` | `status: 'no_response'` | ✅ Pass (`speechRecognizer.test.js`) | *Pending device run* |
| TD-08 | M-04 | Low confidence (`< 0.6`) | `status: 'inconclusive'` (never counted wrong, BR-22) | ✅ Pass (`speechRecognizer.test.js`, `whisperEngine.test.js`) | *Pending device run* |
| TD-09 | M-04 | Valid English/Urdu word (`>= 60`) | `status: 'recognized'` | ✅ Pass (`clarityScorer.test.js`, `whisperEngine.test.js`) | *Pending device run* |
| TD-10 | M-04 | Wrong word or score `< 60` | `status: 'incorrect'` | ✅ Pass (`clarityScorer.test.js`, `whisperEngine.test.js`) | *Pending device run* |
| TD-11 | M-04 | `cancel()` mid-listen | Stops capture & resolves `no_response` | ✅ Pass (`speechRecognizer.test.js`, `whisperEngine.test.js`) | *Pending device run* |
| AI-01 | M-04 | Offline smoke probe (`apple` & `سیب`) | Recognized in `<= 3000 ms` (FR-13) | ✅ Pass (`whisperEngine.test.js`) | Not passed: measured 3.35–3.5 s transcription on Infinix (above the 3000 ms target; tuning maxThreads/temperatureInc pending) |
| AI-02 | M-04 | Sound Imitation levels 1/2/3 (`40/50/60`) + Level 1 vowel energy fallback | Level thresholds enforced (BR-16) | ✅ Pass (`clarityScorer.test.js`, `whisperEngine.test.js`) | *Pending device run* |
| AI-03 | M-05 | Camera consent off (`cameraAllowed: false`) | Zero monitoring, no indicators emitted (BR-24) | ✅ Pass (`visionMonitor.test.js`) | *Pending device run* |
| AI-04 | M-05/M-07 | Sustained stress over `>= 80%` of `10s` window vs single spike | Break triggers on sustained stress only (BR-27) | ✅ Pass (`shouldStartBreak.test.js`, `visionMonitor.test.js`) | *Pending camera wiring* |
| AI-05 | M-06 | Per-target mastery, 3 consecutive correct answers and 2 low rounds. Skip short and partial rounds. | Only change level between eligible rounds (FR-9, BR-14, BR-18) | Pending after Phase 4 changes to `nextDifficulty.test.js` | Pending device run |
