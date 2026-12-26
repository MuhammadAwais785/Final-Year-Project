# M05 Vision AI & Derived Event Shapes

**Owner:** Abdullah (AI Lead) · **SRS:** FR-4, FR-15, FR-19, BR-24, BR-25, BR-27

## Interface

`m05_vision_ai/index.js` exports:

- `subscribeIndicators(childId, callback, options)` → `unsubscribe()`
  - Checks `loadConsent(childId)` (`cameraAllowed === true`) and OS camera permission (`hasCameraPermission()`, BR-24).
  - Emits `{ attention, facePresent, lookingAway, lookedAway, awayDurationMs, headAngle, stress, frustration, boredom, confidence, at }`.
  - `lookedAway` turns `true` only after the child looks away or leaves the frame for `> ATTENTION.LOOKED_AWAY_MS` (`5000 ms`, FR-4) so the Doctor can call attention back.
  - Missing face sets `attention: 0` and `stress: 0` (never triggers a false calming break).
  - Never saves, logs, or uploads camera frames (BR-25).
- `computeAttentionFromFace(face)` & `DEFAULT_SAMPLE_INTERVAL_MS` (`250 ms` = 4 fps)
  - Extracts only `facePresent` and ML Kit head angles (`yawAngle`, `pitchAngle`, `rollAngle`).
- `createCameraAttentionHandler({ detectFaces })` → `{ onFrame, onFaces, dispose }`
  - Front camera adapter for `react-native-vision-camera` + `react-native-vision-camera-face-detector`.
  - Throttles at 4 fps, strips frames down to presence + angles, and feeds `visionMonitor.pushFaceFrame()`.
- `CameraAttentionSensor` (`<CameraAttentionSensor childId={childId} />`)
  - Consent-gated VisionCamera + ML Kit component ready to mount on game screens (connected with Fasih).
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
   { clientId, childId, activity, triggerType, avgStress, peakStress, startedAt, endedAt, completed }
   ```
3. **Level progress (derived from session `level` via M06):**
   ```js
   { clientId, childId, activity, fromLevel, toLevel, at }
   ```
