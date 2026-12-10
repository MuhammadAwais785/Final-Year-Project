# M05 Vision AI & Derived Event Shapes

**Owner:** Abdullah (AI Lead) · **SRS:** FR-15, BR-24, BR-25, BR-27

## Interface

`m05_vision_ai/index.js` exports:

- `subscribeIndicators(childId, callback, options)` → `unsubscribe()`
  - Checks `loadConsent(childId)` from `m01_onboarding/consentStore.js`.
  - Does not start unless `consent.cameraAllowed === true` (BR-24).
  - Emits `{ stress, frustration, boredom, confidence, at }` (each `0–1`).
  - Never saves, logs, or uploads camera frames (BR-25).
- `computeStressFromFace(face, prevFace)` & `DEFAULT_SAMPLE_INTERVAL_MS` (`250 ms` = 4 fps)
  - Uses ML Kit Face Detection fields (`facePresent`, `smilingProbability`, `leftEyeOpenProbability`, `rightEyeOpenProbability`, `headEulerAngleX/Y/Z` — ML Kit does not expose frown).
- `createCameraStressHandler({ detectFaces })` → `{ onFrame, dispose }`
  - Front camera adapter for `react-native-vision-camera` (attached with Fasih on game screens).
  - Throttles at 4 fps before invoking ML Kit and drops frame objects immediately (BR-25).
- `createStressSessionTracker({ childId, activity, onBreakTriggered })`
  - Buffers rolling `BREAK.WINDOW_MS` indicators and triggers `shouldStartBreak()` (M-07) automatically on sustained stress.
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
