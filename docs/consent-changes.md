# Silent Screen | Child consent changes

## Issue found

Leaving the permissions form without saving still allowed games to request the phone's microphone. Device permission can be shared by siblings using the same phone. The app must check the selected child's own record first.

## Parent and child flow

1. In Parent Portal, select a child and open Consent & Permissions.
2. Review the choices and confirm the save with the Parent PIN. Turning off the microphone must also be possible.
3. In Child Mode, check this child's saved choices before opening the games, including the balloon game and games resumed after a calming break.
4. Keep permission requests on the parent side. Give the family a clear next step in English or Urdu when access is missing.
5. Use saved permissions offline and keep camera monitoring and sharing optional.

## Implementation log

- **Consent form** — `ConsentScreen.js` identifies the active child and uses `PinScreen.js` in verification-only mode. Cancelling the PIN prompt preserves the draft. Disabling the microphone also disables camera monitoring and sharing. A parent can save that choice without requesting any phone permissions.
- **Child Mode** — `ChildConsentGate.js` checks the selected child's record and device permission before the game menu and each speech game. A blocked child can go home, retry, or go to the PIN screen. The notice follows the child's language. The editor follows the parent's language.
- **Microphone** — `microphoneAccess.js` checks the child first. Whisper and the balloon game repeat the check before listening. Android and iOS use separate permission checks and requests. Only the parent form requests access.
- **Offline use** — `consentStore.js` validates the child ID, flags, version and timestamp. A missing or unreadable record cannot grant access. No network request is required to read a saved choice.
- **Feedback** — After a successful save, Parent Portal confirms the local change under the greeting for six seconds. It says whether games are on or off for the selected child.
- **Camera** — `visionMonitor.js` checks the saved camera choice and OS permission. It drops the previous child's in-memory samples on stop. `cameraAdapter.js` ignores frames without an active session and discards late results. The iOS camera permission bridge is in `CameraPermission.m`.
- **Sync** — `syncService.js` checks permission before sending queued stress summaries or stress-related break events. Withdrawing sharing leaves those items on the phone. The backend withdrawal route no longer creates microphone consent by default.
- **Concurrent changes** — A newer synced permission record updates the phone. If two phones edit the same version offline, the app keeps any denial and retries with a new version. A phone that remains offline uses its last saved choices until it reconnects.
- **Saving during sync** — If a sync is already running when a parent saves, a second pass checks that child after the first sync finishes.

## Scope

PIN confirmation happens in the mobile app. Cloud requests still use the signed-in guardian's session and the existing child ownership checks. PIN digits are never part of the consent record. This change covers permission checks for the existing camera monitor. Connecting a live camera model is separate work.

## Verification

The local Jest runs passed 1,192 frontend tests across 83 suites and 50 backend tests across 3 suites. ESLint reported no errors in the changed frontend JavaScript. The checks used simulated permissions, storage and network calls. The iOS project references and usage descriptions were checked on Windows. A native iOS build and device checks are pending.

## Device checklist

| Check | Expected result |
| --- | --- |
| Add a child and back out before saving permissions | Child Mode shows a parent help message. The phone does not prompt for microphone permission. |
| Give one child permission, then choose a sibling without consent | Only the first child can open games. |
| Cancel or enter the wrong PIN while saving | The previous choices remain in effect. |
| Confirm microphone access with the camera off | The OS can ask for microphone access. It should not ask for camera access. |
| Use airplane mode with an existing confirmed PIN and saved permissions | Games still work. Saving microphone OFF with the PIN blocks the next game. |
| Deny microphone access in the phone settings and return | Child Mode shows a permission message. The parent can review access from the portal. |
| Turn off mood sharing before reconnecting | Pending mood data stays on the phone while sharing is off. |
| Repeat in Urdu and English | Instructions and blocked states follow the current screen language. |
