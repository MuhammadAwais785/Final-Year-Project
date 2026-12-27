# M05 Vision AI & Derived Event Shapes

**Owner:** Abdullah (AI Lead) · **SRS:** FR-15, BR-24, BR-25, BR-27

## During play

The speech and balloon games use `subscribeHeadPose` in `headPoseSource.js`.
It checks the selected child's saved consent and system permission. A game
can stop the camera for the rest of the visit. Only the parent can allow it.
Android uses CameraX and the bundled ML Kit detector. iOS uses AVFoundation
and Vision. Both modules require a native rebuild. The old app continues
without the gesture if the native module is absent.

The only observation supplied to the Doctor is horizontal head rotation in
degrees, tagged with a temporary token and capture time. No face, more than
one face, or an old result interrupts the sequence. These samples are never
used for stress summaries. Eye contact and emotion classification are pending.

## Expression interface

`m05_vision_ai/index.js` exports:

- `subscribeIndicators(childId, callback)` → `unsubscribe()`
  - Checks `loadConsent(childId)` from `m01_onboarding/consentStore.js`.
  - Does not start unless `consent.cameraAllowed === true` (BR-24).
  - Emits `{ stress, frustration, boredom, confidence, at }` (each `0–1`).
  - Never saves, logs, or uploads camera frames (BR-25).
- `computeStressFromFace(face, prevFace)` & `DEFAULT_SAMPLE_INTERVAL_MS` (`250 ms` = 4 fps)
  - Uses ML Kit Face Detection fields (`facePresent`, `smilingProbability`, `leftEyeOpenProbability`, `rightEyeOpenProbability`, `headEulerAngleX/Y/Z` — ML Kit does not expose frown).
- `createCameraStressHandler({ detectFaces })` → `{ onFrame, dispose }`
  - Adapter for a future expression detector. There is no production expression stream yet.
  - Throttles at 4 fps before invoking ML Kit and drops frame objects immediately (BR-25).
  - Feeds `visionMonitor.pushFaceFrame()`, which streams snapshots to `AppNavigator.js`'s `subscribeIndicators` → `shouldStartBreak` → `saveStressSummary` loop.
- `buildStressSummary({ childId, activity, indicators })` → `Promise<summary | null>`
  - Returns `null` unless **both** `cameraAllowed` and `derivedSyncAllowed` are `true`.

## Agreed Derived Event Shapes (for M08 Sync / Backend)

Every event includes `clientId` so repeated sync requests stay idempotent:

1. **Stress summary (M05):**
   ```js
   { clientId, childId, activity, avgStress, peakStress, sampleCount, at }
   ```
2. **Break event (saved by M07 `CalmingBreakScreen`):**
   ```js
   { clientId, childId, activity, startedAt, endedAt }
   ```
3. **Level progress (optional / derived from session `level`):**
   ```js
   { clientId, childId, activity, fromLevel, toLevel, at }
   ```
