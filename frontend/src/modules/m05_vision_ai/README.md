# M05 • Optional game camera

**Owner** Abdullah (AI Lead) · **SRS** FR-14 to FR-16, UC-9, UC-10, BR-24 to BR-27

## What works in the code

A parent opts in per child. [useGameCamera](useGameCamera.js) connects an active round to
[one camera session](cameraSession.js). The game can stop capture for the rest of the visit.
The parent’s saved permission stays unchanged. A new round clears the Doctor’s previous
turn. Speech, touch matching and balloon activities share the same session rules.

The [observation stream](observationStream.js) handles gaps, signal quality and timing
for one camera start. It finishes counting the last action even when the game closes
the camera during a pause. The [adapter](cameraAdapter.js) converts fractional iOS
capture times to integer milliseconds before measuring intervals. The Doctor and
history both use [the same head direction thresholds](attentionRules.js).

- Check local consent and OS permission without opening a permission prompt in a game.
- Stop on manual opt-out, consent withdrawal, loss of focus, pause, app background,
  profile change and round end. Recheck access before starting again.
- Only the newest session can emit. Ignore a stale permission result or an old camera token.
- Analyse at most one frame per 250 ms. Native code keeps image buffers on the phone,
  with no preview, upload or file output. The camera receives no child ID.
- [Android](../../../android/app/src/main/java/com/silentscreensyndrome/AttentionCameraModule.kt)
  uses CameraX and bundled ML Kit. One detected face must be at least 100 × 100 pixels.
  [ML Kit](https://developers.google.com/ml-kit/vision/face-detection/face-detection-concepts)
  can supply smile and eye-open probabilities near the front. The adapter ignores these
  outside ±18° yaw. A missing probability stays unknown.
- [iOS](../../../ios/SilentScreenSyndrome/AttentionCamera.m) uses AVFoundation and Vision.
  It requires a single face at least 18% of the frame width, confidence of 0.60 or higher
  and available [yaw](https://developer.apple.com/documentation/vision/vnfaceobservation/yaw).
  Both platforms can report pitch and roll when available. The iOS adapter leaves
  smile and eye probabilities unknown.

[The adapter](cameraAdapter.js) drops all fields outside the numeric measurements,
capture time and quality state. The Doctor receives only yaw and time. Missing, multiple,
small or unclear faces, out-of-order readings and gaps of 900 ms interrupt the turn.
Two seconds of unreliable input show a gentle notice. An eight-second stream stall releases
capture. Games remain playable without camera access.

[The Doctor](../m02_avatar/attentionController.js) waves after a turn of at least 30°
to the same side for 2.5 seconds. A 12-second turn can pause play when safe.
Facing forward within 16° for half a second allows a new wave. This is an attention cue.
Eye contact and emotion classification remain unimplemented.

## Pause and optional history

The pause button works without a camera. It offers a guided breathing exercise,
the same prompt again, or a return to the game list. The game keeps its round and
stars in memory. Manual pause cancels an open recording without judging it.
Completed capture goes through processing first. A paused speech round stores
accumulated `pausedMs` when resumed. The [shared duration rule](../../../../backend/src/shared/practiceHistory.js)
excludes that time from practice goals and reports. The daily screen-time cap
remains conservative. Partial rounds do not change difficulty.

Camera consent alone enables live cues. A parent must explicitly enable **Save
attention insights** for local history. **Sync attention insights** is a separate
opt-in. Older camera or mood grants enable neither option. The existing PIN protects
both settings. The [mode policy](../../../../backend/src/shared/attentionPolicy.js)
keeps the more restrictive choice when offline devices conflict.

- [History](attentionHistory.js) counts one turn after 500 ms at 30° or more on the
  same side. Another count needs a clear return within that camera segment. Only
  actual waves and automatic attention pauses enter their respective totals.
- Camera time counts intervals between fresh samples. Clear time requires a single
  usable face at both ends. Neither counter advances through a long signal gap.
  Each segment is grouped by its last capture in the phone's calendar.
- [Storage](attentionStore.js) writes only totals and record metadata at release.
  Older local records are pruned on writes after 35 days, keeping pending uploads.
  A new permission version leaves older pending records local. Disabling history
  stops future collection and hides existing history. It does not erase past cloud records.
- [Uploads](../m08_sync/attentionSync.js) require the matching current consent version
  on phone and server. A late acknowledgement cannot recreate deleted history.
  A permission change invalidates any report still loading on the dashboard.
  The server deduplicates by guardian, child and client ID. Reports fetch recent
  totals only on explicit request with sync permission. The dashboard merges by
  ID and offers seven daily or four weekly bars. The existing derived-data purge
  includes attention summaries. Deleting a profile removes its local and cloud rows.

## Expression scoring is inactive

[The monitor](visionMonitor.js) accepts a separate, time-matched expression estimate
with numeric `at`, `stress` and `confidence`. No production source supplies it yet.
Smile, eye openness, head motion and missing faces cannot generate mood scores.
TensorFlow.js, a validated model, boredom suggestions and device results are pending.

[The scoring policy](stressSignal.js) uses confidence and elapsed time to weight recent
estimates. The proposed minimum confidence is 0.70 and the weight halves each second.
Missing, invalid, duplicate, low-confidence or interrupted readings clear the window.
[M07](../m07_intervention/shouldStartBreak.js) owns the sustained threshold. Current
values are provisional. The camera alone cannot cause an emotional break or alert.

Sharing requires consent at capture and a further consent check before saving.
A future stress summary contains only `clientId`, `childId`, `activity`,
`avgStress`, `peakStress`, `sampleCount` and `at`. Per-frame observations stay out of storage.

## Rollout and evidence still needed

Apply [module-5-attention.sql](../../../../backend/supabase/module-5-attention.sql) to an
existing database before deploying the API and the new client. New installations
can use the updated schema. Verify replay and changing games during pauses, including
stars, pending answers, partial rounds and active minutes. Confirm that local mode
sends no totals, offline retries deduplicate, and a permission change blocks old uploads.

## Local verification on 28 December 2026

The full Jest runs passed with 1,876 frontend tests in 114 suites and 66 backend
tests in 3 suites. ESLint reported zero warnings and errors on the 48 changed
frontend JavaScript files. All 12 changed backend JavaScript files passed syntax checks.

- [Camera to dashboard](../../../__tests__/attentionFlow.integration.test.js) uses simulated
  camera events and in-memory storage. It covers a pause at 12 seconds, fractional
  timestamps, local-only history, interrupted uploads, late responses and account changes.
- [Dashboard tests](../../../__tests__/ParentDashboard.test.js) check that one segment
  counts once across devices and that changing permission invalidates an old report.
  [Break tests](../../../__tests__/visionBreak.integration.test.js) use synthetic
  expression estimates. They provide no evidence about model accuracy.
- [API tests](../../../../backend/__tests__/api.test.js) exercise the Express routes
  with a simulated Supabase client. Separate in-memory PGlite checks covered the
  upgrade from the previous schema, a fresh schema, repeat migration, default values,
  duration bounds, duplicate rejection, the RLS flag, service access and child deletion.
  This fixture supplied the database roles and skipped the unrelated pgcrypto installation.

## Remaining device checks

Both native apps require a rebuild.
Older native installs can supply yaw only. On physical phones check both languages, camera
denial, turning off during startup, replay, parent revocation, background and profile switches.
Check brief and sustained turns during recording and between answers, two faces, poor light,
recovery and stalls. Inspect memory, battery, files and network traffic during offline and
online play. Keep model validation and actual device evidence separate from synthetic inputs.
