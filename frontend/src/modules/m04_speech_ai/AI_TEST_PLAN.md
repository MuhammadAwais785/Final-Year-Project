# Chapter 6 — AI Test Plan & Architecture Notes (M-04 to M-07)

**Owner:** Abdullah (AI Lead) · **Modules:** M-04 Speech AI, M-05 Vision AI, M-06 Difficulty, M-07 Break Trigger

## 1. Architecture & Privacy Design

- **Speech (M-04):** `whisper.rn` (`whisper.cpp`) offline engine. Audio stays in RAM only (PCM streamed into memory, `wavFile: ''`), never written to disk, logged, or uploaded (FR-10, BR-20, SEC-1).
  - Urdu mode forces `language: 'ur'` and passes `acceptedAnswers` as the Whisper `prompt` bias.
  - Bundled models: `ggml-tiny-en-q5_1.bin` and `ggml-tiny-ur-q5_1.bin` (~31 MB each), one per language.
  - Fallback for Level 1 single vowels (`آ`, `ای`, `aa`, `ee`): `scoreVoiceEnergy()` checks voiced duration and RMS energy when STT omits pure vowels.
  - Fallback if `whisper.rn` fails RN 0.88 build: Android on-device `SpeechRecognizer` behind the same `m04_speech_ai/index.js` contract.
- **Vision (M-05):** `react-native-vision-camera` (`4.7.3`, front camera) + `react-native-vision-camera-face-detector` (ML Kit, `1.10.2`) at 4 fps (`250 ms`).
  - Extracts ONLY `facePresent` and head orientation (`yawAngle`, `pitchAngle`, `rollAngle`) — no emotion/frown guesswork and no frame storage (BR-25).
  - Emits `attention` (0–1) and `lookedAway: true` after `> 5000 ms` looking away / missing face (FR-4). Missing face keeps `stress: 0` so stepping out of frame never causes a false calming break.
  - Gated by `loadConsent(childId)` (`cameraAllowed` & `derivedSyncAllowed`, BR-24) and `hasCameraPermission()`.
- **Game Break Trigger (M-07, proposed FR-19 CR):** Even when camera is off, `shouldStartBreak()` triggers after `3` consecutive `no_response` or `4` consecutive `incorrect` attempts.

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
| AI-03 | M-05 | Camera consent off (`cameraAllowed: false`) | Zero monitoring, `CameraAttentionSensor` unmounted, no indicators emitted (BR-24) | ✅ Pass (`visionMonitor.test.js`) | *Pending device run* |
| AI-04 | M-05/M-07 | Sustained stress over `>= 80%` of `10s` window vs single spike or missing face | Break triggers on sustained stress only; missing face gives `stress: 0` (BR-27) | ✅ Pass (`shouldStartBreak.test.js`, `visionMonitor.test.js`) | *Pending camera wiring* |
| AI-05 | M-06 | 3 passed rounds (`>= 70%`), `partial` & `practiced === 0` skipped | Level promotes `1 → 2 → 3` cleanly (BR-14) | ✅ Pass (`nextDifficulty.test.js`) | *Verified with `sessionStore`* |
| AI-06 | M-05 | Child looks away / covers camera `> 5000 ms` then looks back | `lookedAway: true` after 5s, resets immediately on return (FR-4) | ✅ Pass (`visionMonitor.test.js`) | *Pending device run* |
| AI-07 | M-07 | 3 consecutive `no_response` or 4 consecutive `incorrect` without camera | `shouldStartBreak` returns `startBreak: true` (FR-19 CR) | ✅ Pass (`shouldStartBreak.test.js`) | *Pending wiring in game route* |
