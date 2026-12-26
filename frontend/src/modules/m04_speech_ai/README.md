# M04 Speech AI: contract with the games

**Owner:** Abdullah (AI lead) · **Used by:** M03 games (Fasih) · **SRS:** FR-10 to FR-13, BR-20 to BR-23, TBD-01, TBD-03

The games call the recogniser through the interface below. Build a **mock** with exactly this shape first, so the games can be built now. The real on-device model then replaces the mock behind the same interface, and the games do not change.

## Interface

`m04_speech_ai/index.js` exports one object, `speechRecognizer`:

```js
speechRecognizer.recognize({ childId, acceptedAnswers, language, listenMs })
  // → Promise<{ heard, confidence, score, status }>
speechRecognizer.cancel()
```

| Input | Type | Meaning |
| --- | --- | --- |
| `childId` | `string` | Active child profile ID for the local consent check. |
| `acceptedAnswers` | `string[]` | Correct words in the child's language, including synonyms, e.g. `['cat', 'kitty']` or `['بلی', 'بلّی']` |
| `language` | `'en' \| 'ur'` | The child's language. Load the matching model (BR-21). |
| `listenMs` | `number` | How long to listen before giving up (BR-21). Games use about 6000. |

| Output | Type | Meaning |
| --- | --- | --- |
| `heard` | `string \| null` | Best guess of the word said; `null` if no speech |
| `confidence` | `number` 0–1 | Reliability estimate from the audio and transcript. It is a heuristic, separate from model probability. |
| `score` | `number` 0–100 | Estimated match with an accepted answer (BR-23) |
| `status` | see below | The result the game acts on |

`cancel()` stops listening at once. A pending `recognize()` then resolves with `status: 'no_response'`.

## M01 voice screening

The screening passes `screening: true` and an `onPhase` callback. The recorder signals `listening` once capture starts and `processing` after capture stops. `responseMs` estimates the first sustained speech onset from the captured frames. It excludes prompt playback, model startup and transcription. If onset cannot be measured, the result omits that measurement from the average.

All three sections use the child's language model. Screening supplies no expected answer to Whisper and requires a transcript to accept a sound. A microphone, permission or model failure sets `error` so the parent can retry without spending a child's attempt. The controller discards late results and removes transcripts before handing measurements to the scoring code.

The Urdu model was trained on words. Verify isolated sounds separately on real devices. Clarity and response times are practice estimates. The simulated tests do not establish accuracy with children.

## Microphone events

Speech recognition and the balloon game share `micStream.js`. The installed `@fugood/react-native-audio-pcm-stream` package supplies the native `RNLiveAudioStream` recorder on both platforms. Android sends its `data` events through `DeviceEventEmitter`. The iOS recorder uses `NativeEventEmitter` to track subscriptions. Keep the native dependency installed even though the app calls the recorder directly.

Stopping a run immediately blocks its remaining chunks. The stream removes its own subscription when the recorder stops, including after a failed start. The tests in `__tests__/micStream.test.js` use simulated chunks. On a phone, open the balloon game twice and then a speech game to check microphone handoff.

## Status rule (apply in this order)

| Status | When | Game does |
| --- | --- | --- |
| `no_response` | Nothing said within `listenMs` | "Say it again" |
| `inconclusive` | `confidence` below the minimum (start with 0.6; final value is TBD-03) | Asks again; **never counted as wrong** (BR-22) |
| `recognized` | `heard` matches an accepted answer **and** `score` ≥ threshold (start with 60; TBD-03) | Praise and stars |
| `incorrect` | Clear speech, but a different word or `score` below the threshold | Gentle "try again", hint after 2 misses |

Compare words after normalising: lower case, trimmed, punctuation removed. For Urdu, also unify Arabic and Urdu letter forms (ي → ی, ك → ک, ه → ہ) and remove diacritics, so `سيب` and `سِیب` both match `سیب`.

## Rules

- **Privacy (BR-20, SEC-1):** audio is processed on the phone only. Never save, log or upload audio or transcripts of it. Return only the fields above.
- **Permission** — Call `checkChildMicrophone(childId)` before each listen. Only a saved grant for that child and current OS permission allow capture. Return `inconclusive` on denial (BR-22). The PIN-protected parent form handles system prompts.
- **Offline:** recognition must work without internet (OE-5).
- Thresholds go in `src/utils/constants.js`, not hard-coded in the model code.

## The mock (first task)

The mock follows the same interface. It waits `listenMs`, then returns `recognized`, unless a test or the dev screen gallery calls `simulate()` first:

```js
mockRecognizer.simulate('correct' | 'wrong' | 'unclear' | 'silence');
// correct → recognized, wrong → incorrect, unclear → inconclusive, silence → no_response
```

Add unit tests for the status rule (SRS Appendix B.2: TD-07 to TD-11).

## Related AI contracts (M05–M07)

| Module | Owner | Interface | Rules |
| --- | --- | --- | --- |
| M05 Vision | Abdullah | `subscribeIndicators(callback)` returns `unsubscribe`; callback receives `{ stress, frustration, boredom, confidence, at }`, each 0–1 | Start only if the child's consent has `cameraAllowed: true` (`m01_onboarding/consentStore.js`, BR-24). Stop at once when it is turned off. Never store or upload frames (BR-25). |
| M06 Difficulty | Abdullah | `nextDifficulty(history)` → level | Up one step after 3 passed rounds in a row, down one step after 2 failed rounds in a row, only between rounds (BR-14, FR-17). Missed words come back in the next round (`wordsToReview`). Start at level 1 or the last played level. Levels are the numbers in `LEVELS`. |
| M07 Trigger | Abdullah | `shouldStartBreak(recentIndicators)` → `{ startBreak, stressedActivity }` | Only when stress stays above the threshold for a sustained time, not one spike (BR-27). |
| M07 Screens | Fasih | Calming break screens | Already designed in `docs/design/screens/calming_break_*`. |

## Real recogniser (on device)

`appRecognizer.js` is the real recogniser the app uses. `whisperEngine.js` holds its logic:

- **Models:** `whisper.rn` with two bundled tiny models (~31 MB each), one per language. Single sounds and syllables use the English one in both languages (`modelLanguage()`).
- **Audio:** PCM is streamed into memory and never written to a file (`wavFile: ''`), logged or uploaded (BR-20).
- **End of speech:** the recording stops after about 800 ms of quiet that follows the child's speech. `listenMs` is the hard cap: the recording always ends by then.
- **Tuning:** the microphone levels and the timing live in `SPEECH_AUDIO` in `src/utils/constants.js`. They were measured on one phone, so re-check them on the demo phone.
- **Tests:** Jest uses the mock recogniser (`mockRecognizer.js`) through `jest.setup.js`, so no test touches the microphone or the model. The `whisperEngine` tests build the engine from fakes.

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
