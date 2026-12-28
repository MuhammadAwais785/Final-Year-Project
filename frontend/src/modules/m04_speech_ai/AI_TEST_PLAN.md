# Chapter 6 — AI Test Plan & Architecture Notes (M-04 to M-07)

**Owner:** Abdullah (AI Lead) · **Modules:** M-04 Speech AI, M-05 Vision AI, M-06 Difficulty, M-07 Break Trigger

## 1. Architecture & Privacy Design

- **Speech (M-04)** uses local Whisper and a memory stream. Verify the no-audio requirement on the target phone in addition to reviewing the payload fields (FR-10, BR-20, SEC-1).
  - The app bundles `ggml-tiny-en-q5_1.bin` and `ggml-tiny-ur-q5_1.bin`. Screening, ordinary words and nature sounds use the profile language without an answer prompt.
  - Classic imitation uses the same language rule at every level. Check both native script and Roman variants. Never supply a reference answer to the decoder.
  - A voiced recording with an empty transcript is inconclusive at every level. Include a sustained wrong sound at equal loudness as a negative example. The model may still transcribe a wrong sound as the expected answer.
  - No alternative Android speech engine is wired into the current recognition path. See the [Module 4 review](../../../../docs/module-4-speech.md) for remediation and evidence requirements.
- **Vision (M-05):** `react-native-vision-camera` (front camera) + ML Kit Face Detection at 2–5 fps (`250 ms` = 4 fps).
  - Uses `facePresent`, `smilingProbability`, `leftEyeOpenProbability`, `rightEyeOpenProbability`, `headEulerAngleX/Y/Z` (no frown).
  - Frames are dropped immediately after deriving `0–1` indicators (BR-25). Gated by `loadConsent(childId)` (`cameraAllowed` & `derivedSyncAllowed`, BR-24).

## 2. Chapter 6 AI Test Cases

The M-04 identifiers below follow SRS Appendix B.2. Match the exact scenario and input when collecting device evidence. The [local regression](../../../../docs/module-4-speech.md) on 28 December 2026 passed with simulated microphone input, model responses and database calls. The automated column describes related checks. The last column records phone evidence separately.

| Case ID | Module | Test Scenario | Expected Outcome | Automated Unit Status | Real Device Result (Phone) |
|---|---|---|---|---|---|
| TD-07 | M-04 | Apple, English, correct | Recognize and score the word | `whisperEngine.test.js` uses apple | Pending |
| TD-08 | M-04 | Ball, English, incorrect pronunciation | Give supportive feedback | `speechRecognizer.test.js` simulates a wrong answer. Verify feedback separately. | Pending |
| TD-09 | M-04 | سیب, Urdu, recognizable | Recognize and score the word | `whisperEngine.test.js` checks سیب | Pending |
| TD-10 | M-04 | کتاب, Urdu, low confidence | Mark inconclusive. Exclude from score and accuracy. | Added cases for null scores, retries and summaries in `whisperEngine.test.js`, `practiceCharts.test.js` and backend `services.test.js`. Passed locally. | Pending with exact input |
| TD-11 | M-04 | Cat, English, silence | Return no response and show the retry flow | `speechRecognizer.test.js` and `whisperEngine.test.js` cover silence | Pending |
| TD-12 | M-04 | رنگ, Urdu, microphone denied | Display the permission message without charging an attempt | Access checks in `childConsentAccess.test.js`. New engine and Urdu game cases in `whisperEngine.test.js` and `SpeechGameSessions.test.js` passed locally. | Pending with the exact prompt and OS permission change |
| AI-07 | M-04 | No frames, mic busy, stalled transcription, late result or double tap | Keep the same question. Score just the real answer on retry. Preserve earlier answers on exit. | Cases added in `whisperEngine.test.js`, `micStream.test.js`, `playPrompt.test.js` and `SpeechGameSessions.test.js`. Passed locally. | Pending in both languages, including switching from the balloon game |
| AI-01 | M-04 | Offline apple and سیب | Time from speech end to first feedback. Report PER-1 at 1 s and FR-13 at 3 s. | Cases added in `whisperEngine.test.js`, `SpeechGameSessions.test.js` and `speechDeviceCheck.test.js`. Passed locally. | Earlier Infinix transcription took 3.35–3.5 s. Repeat with current settings and feedback timing. |
| AI-02 | M-04 | Single sounds, half a pair, full pair, wrong consonant and a wrong sound at equal loudness | Check separate partial and correct cutoffs, language selection and false accepts | Cases in `speechPolicy.test.js` and `whisperEngine.test.js` passed locally | Pending |
| AI-06 | M-04 | Cancel during capture or transcription | Release resources and ignore the late response in the game | `whisperEngineRaces.test.js` and `SpeechGameVoiceRaces.test.js` | Pending |
| AI-03 | M-05 | Camera consent off (`cameraAllowed: false`) | Zero monitoring, no indicators emitted (BR-24) | ✅ Pass (`visionMonitor.test.js`) | *Pending device run* |
| AI-04 | M-05/M-07 | Sustained stress over `>= 80%` of `10s` window vs single spike | Break triggers on sustained stress only (BR-27) | ✅ Pass (`shouldStartBreak.test.js`, `visionMonitor.test.js`) | *Pending camera wiring* |
| AI-05 | M-06 | Per-target mastery, 3 consecutive correct answers and 2 low rounds. Skip short and partial rounds. | Only change level between eligible rounds (FR-9, BR-14, BR-18) | Passed locally in `nextDifficulty.test.js` | Pending device run |

## 3. Review game thresholds on held-out speakers

The final cutoffs are still open in the SRS. This procedure evaluates the current scoring rules. It does not train Whisper. Record the device, build, model revision and noise condition separately for each evaluation. Compare one build and condition at a time.

1. Obtain consent before any child evaluation. Assign a random positive integer to each speaker for this study. Assign each speaker to calibration or validation before collecting trials. Never use the same speaker in both sets, even across languages.
2. Have a listener judge each spoken attempt against the target without seeing the app result. Record `recognized` for a full match, `partial` for a close but incomplete answer and `incorrect` for a different response. Include wrong sounds at the same volume, one syllable of a pair and both syllables. Record ambiguous human judgements and equipment failures separately as skipped, with reasons.
3. For judged trials, record the app's score from **Parent Portal → Dashboard → Clarity scores**. Keep a row for a judged spoken answer that the app could not score and use JSON `null`. A real zero must stay zero. Exclude parent overrides and do not save any audio, transcripts, names, profile IDs or contact details.
4. Keep the JSON array in a private folder outside the repository. The example below shows the format only. It supplies no measured results.

```json
[
  {"language":"ur","task":"imitation","band":4,"level":2,"speaker":101,"split":"calibration","expected":"partial","score":50},
  {"language":"ur","task":"imitation","band":4,"level":2,"speaker":202,"split":"validation","expected":"recognized","score":null}
]
```

Use `en` or `ur`. Choose `word`, `colour`, `imitation` or `nature` for the task. Band 3 covers age 3, band 4 covers age 4 and band 5 covers ages 5–7. Use the actual difficulty from 1 to 3. Run the following from the frontend folder after collecting trials.

```powershell
node scripts/calibrateSpeech.js "D:\\Private\\speech-trials.json"
```

The [local tool](../../../scripts/calibrateSpeech.js) compares cutoff pairs on calibration trials alone. It maximises the mean recall of the three labels among scored attempts and breaks ties by fewer false full matches. `coverage` is the fraction of judged trials with a numeric score. Read coverage, skipped counts, speaker counts and false accepts alongside balanced accuracy. These metrics do not establish the FR-11 recognition rate.

A group missing any scored label has no three-class evaluation for that split. Some tasks may never produce a middle score. Collect relevant examples and review the scorer before proposing threshold changes. Never claim validation from a small sample. Compare the current and proposed rules on the separate validation speakers. Keep an independent final speaker set if the validation results influence further tuning. Only manually reviewed rules go in [speechPolicy.js](speechPolicy.js). The script writes no settings or trial files.

## 4. Device check in a real game

**Status on 28 December 2026** — The local cases in `SpeechCheckCard.test.js`, `speechDeviceCheck.test.js` and `SpeechGameSessions.test.js` passed. New phone measurements and build evidence are pending. The earlier transcription times measure a different interval.

1. Obtain explicit permission and use a dedicated test profile. Normal gameplay updates rewards, progress and the sync queue. Record device class, OS, build, model revision, cold or warm start and speaker split outside the app. Keep names, account data, transcripts, raw audio and video out of the study notes.
2. In a development build, complete setup and open **Parent Portal → Speech check · Dev** under Helper Mode. Confirm evaluation consent and select the actual room condition. This does not grant microphone permission. The profile consent and OS microphone checks still apply on each listen.
3. Within ten minutes play one round of Object Naming, spoken Colour Matching, Sound Imitation or Nature. An independent listener needs the target and trial order, with no access to the app's answer. Record their decision before feedback, including retries. Count a close sound as partial. Mark silence separately. Mark ambiguous or unmatched observations as skipped. Do not use Helper Mode for validation.
4. Return through the PIN. Match each automatic attempt to the listener's notes, label every row and choose **Show results**. Review individual scores and times with Previous and Next. Only the first round is observed. Replays without answers, suppressed invitations and manual awards have no rows. Technical failures and interrupted captures have separate counters. Note abandoned trials outside the app.
5. Copy only anonymous counts and individual delays to the study sheet before clearing the check. The additional observations live only in memory. Repeat separately for each language, task, level, speaker and room. Deliberately include wrong and incomplete answers at similar volume. Recalculate pooled metrics from counts and raw delays within each group. Averaging round percentages or percentiles can distort the result.

### Interpret the numbers

The positive decision is accepting a **full** match. A partial or different answer accepted as full is a false positive. A full answer scored partial or incorrect is a false negative. Accuracy, precision, recall, F1 and specificity use only observer-judged speech with a machine score. Coverage is scored speech divided by all observer-judged speech. The full-target hit rate includes missed voice and unclear results in its denominator. Observer silence, silent accepts, skips, failures and missing times must be reported separately. An empty denominator has no percentage.

For FR-11 and PER-3 report the quiet, held-out word set in each language separately, including the hit rate, false accepts, coverage and speaker count. The minimum is 85% and the target is 90%. A round of in-game decisions cannot establish these targets by itself. PER-3 mentions a recorded test set. BR-20 forbids saving practice audio. Use an independently approved dataset for that protocol and keep live observation results separate.

The engine estimates the last voiced 20 ms frame from the final PCM chunk arrival minus trailing quiet time. The game takes a monotonic sample on the first animation frame requested after the feedback message commits. This includes endpoint waiting (often 800 ms), stop, decoding and scheduling. It excludes unvoiced attempts. Background noise, native buffers, a busy JS thread and display timing affect the estimate. It does not measure speaker output or physical screen presentation. Verify those independently on the target phone. Report sample count, missing times, median, nearest-rank p95, maximum, and counts below 100 ms, at most 1 second (PER-1) and at most 3 seconds (FR-13). Compare unrounded delays. A 12-second recovery timeout does not meet either timing requirement.

### Evidence still needed

| Phone check | Evidence to record | Status |
| --- | --- | --- |
| TD-07 through TD-12 | Exact prompt, language, expected decision and visible response. The game shuffles targets. Leave an unavailable prompt pending. | Pending |
| Interruption and recovery | Background during capture and decoding, resume, replay, retry after permission denial, then switch from balloon to speech. Confirm no stale answer or duplicate award. | Pending |
| Airplane mode | With the app loaded, turn off Wi-Fi and mobile data before arming. Verify the link label, feedback, local session, report and queue after a restart. Check cold start separately with a self-contained build. | Pending |
| Sync recovery | With the Phase 4 migration and API in place, reconnect, retry sync twice and verify that each attempt and reward appears once after restore, including partial and unclear outcomes. | Pending |
| Privacy and scope | Inspect authorised local storage and request field names for the test profile. Confirm no audio, transcripts or device-check labels or delays. Clear, revoke consent, change profile and sign out. Confirm the check disappears. | Pending |

The network label uses the phone's link state during the round. A connected link does not establish server reachability. An unknown or changing link cannot prove a fully offline run.
