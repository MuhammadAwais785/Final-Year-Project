# M04 Speech AI: contract with the games

**Owner:** Abdullah (AI lead) · **Used by:** M03 games (Fasih) · **SRS:** FR-10 to FR-13, BR-20 to BR-23, TBD-01, TBD-03

The games use the on-device recogniser in [appRecognizer.js](appRecognizer.js). Jest substitutes a mock for game tests. See the [Module 4 audit and implementation plan](../../../../docs/module-4-speech.md) for gaps between the current code and the SRS.

## Interface

Games import `speechRecognizer` from `m04_speech_ai/index.js`.

```js
speechRecognizer.recognize({ childId, acceptedAnswers, language, listenMs, level, policy, screening, measureResponse, onPhase, onSpeechEnd })
  // → Promise<{ heard, confidence, score, status, error?, responseMs? }>
speechRecognizer.cancel()
```

| Input | Type | Meaning |
| --- | --- | --- |
| `childId` | `string` | Active child profile ID for the local consent check. |
| `acceptedAnswers` | `string[]` | Correct words in the child's language, including synonyms, e.g. `['cat', 'kitty']` or `['بلی', 'بلّی']` |
| `language` | `'en'` or `'ur'` | Profile language for every game and screening level. |
| `policy` | optional object | Immutable round snapshot from [speechPolicy.js](speechPolicy.js). |
| `listenMs` | `number` | Maximum listening window (BR-21). Games allow 6000, 8000 or 10000 ms according to the child's pace. |
| `level` | optional number | Classic imitation level 1, 2 or 3. Nature sound matching is applied separately in the game. |
| `screening` | optional boolean | Enable baseline rules including profile language and speech onset timing. |
| `measureResponse` | optional boolean | Request speech onset timing during a game while keeping the game's scoring and microphone error handling. |
| `onPhase` | optional callback | Receive listening and processing state changes. |
| `onSpeechEnd` | optional callback | Receive the estimated speech endpoint in monotonic milliseconds when the recording passes the voice gate. Used by the development [device check](AI_TEST_PLAN.md#4-device-check-in-a-real-game). |

| Output | Type | Meaning |
| --- | --- | --- |
| `heard` | `string \| null` | Best guess of the word said; `null` if no speech |
| `confidence` | `number` 0–1 | Reliability estimate from the audio and transcript. It is a heuristic, separate from model probability. |
| `score` | number 0–100 or null | Estimated match with an accepted answer (BR-23). Silence, unclear speech, parent decisions and technical failures have no machine score. A clear mismatch can score zero. |
| `error` | optional string | Check first. The game receives `phoneBlocked`, `consentNeeded`, `readFailed`, `microphone` or `engine`. Screening groups recorder failures under `engine`. |
| `status` | see below | Only evaluate an answer when `error` is absent. |
| `responseMs` | optional number or null | Estimated start of speech in the recording. [Module 6](../../../../docs/module-6-difficulty.md) retains timing only for scored machine responses. |

`cancel()` invalidates the current capture and requests a native stop. A pending `recognize()` resolves with `status: 'no_response'`. Use `cancelListening()` in games so a cancelled result never reaches scoring.

## M01 voice screening

The screening passes `screening: true` and an `onPhase` callback. The recorder signals `listening` once capture starts and `processing` after capture stops. `responseMs` estimates the first sustained speech onset from the captured frames. It excludes prompt playback, model startup and transcription. If onset cannot be measured, the result omits that measurement from the average.

All three sections use the child's language model. Screening supplies no expected answer to Whisper and requires a transcript to accept a sound. A microphone, permission or model failure sets `error` so the parent can retry without spending a child's attempt. The controller discards late results and removes transcripts before handing measurements to the scoring code.

The Urdu model was trained on words. Verify isolated sounds separately on real devices. Clarity and response times are practice estimates. The simulated tests do not establish accuracy with children.

## Microphone events

Speech recognition and the balloon game share `micStream.js`. The installed `@fugood/react-native-audio-pcm-stream` package supplies the native `RNLiveAudioStream` recorder on both platforms. Android sends its `data` events through `DeviceEventEmitter`. The iOS recorder uses `NativeEventEmitter` to track subscriptions. Keep the native dependency installed even though the app calls the recorder directly.

Pass the handler used for `start(handler)` to `stop(handler)`. The stream drops late chunks and ignores cleanup from an older recording. The tests in `__tests__/micStream.test.js` use simulated chunks. On a phone, open the balloon game twice and then a speech game to check microphone handoff.

[Speech capture](speechCapture.js) requires at least one complete 20 ms frame. Recovery deadlines in [constants](../../utils/constants.js) allow 15 s each for permission and model setup, the listen window plus 4 s for capture and 12 s for transcription. A retry waits up to 4 s for an earlier job on the same model to settle before opening the microphone. If it stays busy the app offers recovery again. Measure normal end-of-speech latency separately for FR-13 and PER-1.

## Status rule (apply in this order)

| Status | When | Game does |
| --- | --- | --- |
| `inconclusive` with `error` | Permission, recorder, model or timeout failure | Keep the same prompt. Offer retry or exit. No attempt, hint, score or reward. |
| `no_response` | Recorded silence or too little voiced audio | Keep the existing hint and retry flow. No clarity score. |
| `inconclusive` without `error` | Low confidence, conflicting colours, a known filler or voiced audio with no usable words | Encourage another try. No score, new hint or stars. |
| `recognized` | A transcript matches at or above the applicable threshold | Praise and stars |
| `partial` | Scored effort between the two cutoffs | Encourage a retry, follow the hint ladder and award no stars yet |
| `incorrect` | Clear mismatch below the partial cutoff | Gentle retry, hint after two misses |

Compare words after normalising: lower case, trimmed, punctuation removed. For Urdu, also unify Arabic and Urdu letter forms (ي → ی, ك → ک, ه → ہ) and remove diacritics, so `سيب` and `سِیب` both match `سیب`.

## Accuracy and practice

[Shared scoring](../../../../backend/src/shared/speechScoring.js) counts each completed question once. A later match replaces earlier misses for that question. An unresolved partial or incorrect answer stays in the scored total. The best partial counts as close if no full answer followed. A parent acceptance closes the question without an AI judgement. Repeating the same target after a match or after the attempt limit starts a new question.

The dashboard and reports divide `matched` by `scored`. `practiced` and `correct` remain game totals, including accepted help. Missing attempt history contributes practice only. No scored questions means a null percentage, shown as a dash or N/A in the ASCII PDF. A real zero remains 0%. This measures game answers and cannot establish model accuracy.

Phase 3 adds a separate count of correct answers without help. The current rule requires a score of at least 60, with no hint, wrong answer or silent turn on the question. An unclear recording alone is neutral. Weekly words can include scored retries. A scheduled skill needs the same target answered independently in two completed rounds. [Progress and restore rules](../../../../docs/module-4-speech.md) describe how these counts differ from game rewards and level changes.

## Rules

- **Privacy (BR-20, SEC-1):** audio is processed on the phone only. Never save, log or upload audio or transcripts of it. Return only the fields above.
- Call `checkChildMicrophone(childId)` before every listen, including retries. Only saved consent for that child and current OS permission allow capture. The PIN-protected parent form handles system prompts. Opening it exits the game and saves any earlier attempts as a partial session.
- **Offline:** recognition must work without internet (OE-5).
- [Scoring policy](speechPolicy.js) snapshots thresholds by language, task, age band and level. A score of 50 starts the provisional partial range. Full matches start at 60 for naming and colours and 70 for imitation and nature. [Calibration procedure](AI_TEST_PLAN.md) covers validation before changing these defaults.

## Mock recogniser

Jest injects the [scripted recogniser](../../../test-utils/mockRecognizer.js) through `jest.setup.js`. Game tests can queue statuses. A single simulation takes precedence over the queue. All simulations keep the same cancel behaviour. Neither this mock nor the [whole-call smoke helper](../../../test-utils/whisperSmokeTest.js) is exported by the app.

```js
mockRecognizer.simulate('correct' | 'close' | 'wrong' | 'unclear' | 'silence');
// correct → recognized, close → partial, wrong → incorrect, unclear → inconclusive, silence → no_response
```

Use the [Appendix B.2 mapping](AI_TEST_PLAN.md) for TD-07 through TD-12. A cancelled capture is a separate lifecycle case.

## Related AI contracts (M05–M07)

| Module | Owner | Interface | Rules |
| --- | --- | --- | --- |
| M05 Vision | Abdullah | [One game camera](../m05_vision_ai/README.md) gives the Doctor head direction and capture time. Expression scores await an evaluated model. | Require parent consent and device permission. Stop at once when turned off (BR-24). Never store or upload frames (BR-25). |
| M06 Difficulty | Abdullah | `summarizeActivityLevels(history)` | [Shared level rules](../../../../docs/module-3-levels.md) require mastery per target and three consecutive correct answers. Only full regular rounds can change the level. |
| M07 Trigger | Abdullah | `shouldStartBreak(recentIndicators)` → `{ startBreak, stressedActivity }` | Only when stress stays above the threshold for a sustained time, not one spike (BR-27). |
| M07 Screens | Fasih | Calming break screens | Already designed in `docs/design/screens/calming_break_*`. |

## Real recogniser (on device)

[appRecognizer.js](appRecognizer.js) connects the native microphone and language models. [whisperEngine.js](whisperEngine.js) manages cancellation, deadlines and native jobs. [speechResult.js](speechResult.js) handles confidence and calls [ClarityScorer.js](ClarityScorer.js).

- **Models** use two bundled Whisper tiny models (~31 MB each). All levels use the profile language. Accepted answers are compared after decoding and never included in the Whisper request.
- **Audio:** PCM is streamed into memory and never written to a file (`wavFile: ''`), logged or uploaded (BR-20).
- **End of speech** uses about 800 ms of quiet after sustained speech. The listening timer starts once the recorder has started. It does not bound model loading or the current transcription job.
- **Tuning:** the microphone levels and the timing live in `SPEECH_AUDIO` in `src/utils/constants.js`. They were measured on one phone, so re-check them on the demo phone.
- Jest uses simulated PCM, microphone events and model responses. See the [device procedure](AI_TEST_PLAN.md#4-device-check-in-a-real-game) for separate measurements.

## Speech models and data

Both models are Whisper tiny (OpenAI, MIT licence), fine-tuned by us on a laptop and quantised to q5_1. "Accepted" means the app's own scoring passed the word. No test speaker was used in training.

Words are transcribed **without** a prompt. Told the answer, the model writes it even for a near miss ("eelow" → "yellow"). "Before" is the original multilingual tiny model with the prompt, as the app used it.

| Right words accepted | Test | Before | Now |
| --- | --- | --- | --- |
| Urdu, the game's own words | cut from dramas and vlogs (75 clips, noisy) | 29.3% | 85.3% |
| Urdu, the game's own words | one computer voice (34 words) | 73.5% | 88.2% |
| Urdu, 246 general words | 4 adults (984 clips) | 55.4% | 86.7% |
| English, 16 of the game's own words | mostly adults (447 clips) | 57.5% | 88.8% |
| English, numbers 1-10 | 11 children, mean age 4.9 (202 clips) | 55.9% | 82.7% |

| Wrong pronunciations accepted (lower is better) | Before | Now |
| --- | --- | --- |
| English near misses ("eelow", "wed", "fis"), computer voices | 15% | 19% |
| Urdu near misses, one consonant changed, computer voice (58 clips) | 20.7% | 15.5% |
| A completely different word | 0.2% to 2.7% | 0% to 1.3% |

Limits: near misses are still the weak point, and they were tested with computer voices only. New words that were not in training do worse (Urdu 53.5%, English 48.4%), so retrain or test before adding a word to a game. No test with Urdu-speaking children playing the game has been done yet. All tests ran on a laptop.

Training data:

- Urdu: Mozilla Common Voice 17 Urdu (CC0); game words cut from UrduSpeech (ASLP-lab, paper CC BY 4.0); computer voices (Piper); Urdu Speech Dataset, 250 isolated words (CC BY-NC-SA, **non-commercial use only**).
- English: JIBO Kids Corpus (Shankar et al., 2024, CC BY 4.0); speechocean762; Speech Commands v0.02 (Google, CC BY 4.0); Multilingual Spoken Words (MLCommons, CC BY 4.0); wrong pronunciations made with a computer voice (Piper libritts_r).
- English test only: Children speech recording (Kennedy et al., Zenodo 200495, CC BY 4.0).
