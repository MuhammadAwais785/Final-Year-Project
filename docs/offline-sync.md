# Offline sync

## Issues found

The portal refreshed the cloud totals before a manual sync finished. It used an old server timestamp as proof that everything was backed up. A response from a previous child could also update the newly selected child's screen. The previous shared sync job could ignore another child's save.

## Changes

- Added React Native NetInfo to observe connection changes on Android and iOS. A new native build is required.
- `AppNavigator.js` and `useOfflineSync.js` start sync for the signed-in guardian's children on login, launch, return to the foreground and reconnection. Saving a change schedules that child. Repeated taps share a running request. A new save during upload schedules another pass. Logging out or removing a profile stops subsequent requests for it.
- `pendingSync.js` uses the same local records, permission checks and saved versions for the count and the uploader. A saved empty goal list means the parent removed the goals. Unreadable goal data cannot clear cloud goals.
- `syncService.js` sends bounded batches, keeps attempts with their sessions and checks server acknowledgements before marking records as uploaded. If a later batch or profile update fails, confirmed changes stay confirmed. Replaying an accepted batch can add zero new rows.
- Speech history version 2 restores original attempts for each child once, including on phones that already restored trophies. A failed page leaves the upgrade pending. Session IDs and attempt identities prevent duplicate credit. The phone keeps pending rounds in full and stores report totals for the last 30 days when older synced rounds leave the 200-session cache. The window is measured from the end of each session.
- `ChildSyncCard.js` and `ParentPortalScreen.js` show English and Urdu feedback for the selected child. The screen discards late alerts and sync results from the previous profile. A local read failure or a failed cloud status check cannot turn into a success message.

## What the count means

Each saved game session and each of its attempts count as separate server records. A shareable mood summary or break counts once. A changed set of goals, an avatar, a consent update and each baseline awaiting upload count once each. Mood records the parent has chosen to keep on the phone are excluded.

## Parent flow

1. Select a child in Parent Portal. The card first checks the phone. A cloud session total can appear alongside a pending count because a session contains multiple records.
2. Lose connectivity and save progress. The card shows the offline message and the number of eligible records waiting on the phone. The manual button is disabled while the phone is offline.
3. Reconnect with the app open. Sync resumes automatically. If the operating system has suspended or closed the app, sync resumes when it next runs. There is no separate operating system background service.
4. Network errors, timeouts, HTTP 408, 429 and server errors get up to three retries after 1, 2 and 4 seconds. Other client errors stop immediately. After a failure, tap **Try Again**. A session rejection follows the existing sign-in flow.
5. **Sync Now** waits for the selected child's upload. The card shows **All up to date** only after checking for pending work and reading the cloud status successfully.

## Local verification

All 1,224 frontend tests passed across 86 suites. The 21 new tests in
`offlineSync.test.js` and `offlineSyncPortal.test.js` simulate connectivity,
storage, service responses, profile switching and retries. The focused run
passed 51 tests across five suites. ESLint passed for the changed JavaScript.
Android `:app:compileDebugKotlin` passed and the generated package list includes
NetInfo. The arm64-v8a debug APK built successfully with `:app:assembleDebug`.
It installed and opened on a physical itel C671L over USB with Metro running.
The app displayed **Silent Screen**, **Sign in** and **Forgot password**. The
startup check found no React Native or Android runtime errors. Signed-in sync
and iOS still need device verification.

## Device checks still needed

Install the updated native dependencies and rebuild the app. For iOS, install the pods on a Mac before building. Use two test profiles and a test account with an existing PIN.

| Action | Expected result |
| --- | --- |
| Go offline, finish a short game and open the portal | Saved progress appears in the selected child's pending count. |
| Switch children, then change the language | The count and alerts belong to the selected child. Messages follow the parent's language. |
| Reconnect with the portal open | Sync starts automatically. Once confirmed, the count clears. |
| Interrupt an upload and retry | Unconfirmed records remain on the phone. Confirmed sessions and attempts appear once in the cloud. |
| Revoke mood sharing before reconnecting | Private mood summaries and stress-related breaks stay on the device. |
| Close the app while offline, then reopen online | Saved work resumes when the account is restored. |
| Log out during a slow upload and sign in with another account | The earlier child's alerts and status stay out of the new account. |
