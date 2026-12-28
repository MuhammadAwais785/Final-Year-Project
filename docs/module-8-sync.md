# Module 8 • Offline practice and sync

**28 December 2026** • Local implementation and source review. No build, test run, production migration, deployment or phone measurement is recorded for these changes.

## What a family sees

1. A parent signs in and sets up each child while connected. On a new phone, allow the first profile and permission download to finish. The parent needs a connection for first sign-in and new PIN setup.
2. A previously configured child can practise offline. The app saves the last scored speech attempt, including a zero-star attempt, or the last rewarded touch or balloon turn. The turn and cumulative stars share one encrypted write.
3. If the process stops, the next startup recovers the last durable game record under the original round ID. Completed speech answers become a partial session if the round was unfinished. When the same regular speech game, language, level and prompt set are available, the remaining prompts start a new round. It does not restore an open microphone, in-flight scoring, timers, streaks or animations. Touch and balloon recover earned rewards. Focused practice and these play modes start a fresh round.
4. The child can keep playing while sync runs. In Parent Portal, select the child and look at Cloud sync. The card shows pending items, the last successful pass on this phone and three recent entries from a rolling history of twelve. Try Again and Sync Now use the same scheduler. A partial result means at least one item was confirmed before a later step failed.
5. At 10% battery or lower while unplugged, sync pauses before the next request. Charging or a higher reading allows the next poll, reconnect or resume to proceed. This threshold is an implementation choice. Missing battery information does not block a save.

## How the code is organised

| Responsibility | Main files |
| --- | --- |
| Encrypted records, upgrade and retry | [protectedStorage.js](../frontend/src/storage/protectedStorage.js), [StorageGate.js](../frontend/src/storage/StorageGate.js) |
| Stored turns and replay | [rewardStore.js](../frontend/src/modules/m03_games/rewardStore.js), [roundRecovery.js](../frontend/src/modules/m03_games/roundRecovery.js), [sessionStore.js](../frontend/src/modules/m03_games/sessionStore.js) |
| Account lifecycle, power, timers and jobs | [useOfflineSync.js](../frontend/src/modules/m08_sync/useOfflineSync.js), [syncScheduler.js](../frontend/src/modules/m08_sync/syncScheduler.js), [backgroundSync.js](../frontend/src/modules/m08_sync/backgroundSync.js), [syncRunner.js](../frontend/src/modules/m08_sync/syncRunner.js) |
| Retry, batches and per-child reconciliation | [syncService.js](../frontend/src/modules/m08_sync/syncService.js), [progressUpload.js](../frontend/src/modules/m08_sync/progressUpload.js), [profileSync.js](../frontend/src/modules/m08_sync/profileSync.js), [sync folder](../frontend/src/modules/m08_sync) |
| Parent feedback | [ChildSyncCard.js](../frontend/src/modules/m08_sync/ChildSyncCard.js), [syncHistory.js](../frontend/src/modules/m08_sync/syncHistory.js) |
| Account ownership, receipts and concurrent updates | [sync routes](../backend/src/routes/syncRoutes.js), [profile routes](../backend/src/routes/profileRoutes.js), [database functions](../backend/supabase/module-8-sync.sql) |

## Data protection and recovery

All app-owned AsyncStorage values under `@silent_screen/` pass through an AES-256-GCM adapter. It binds a value to the storage key. Android uses [Android Keystore](https://developer.android.com/privacy-and-security/keystore) and [AES-GCM](https://developer.android.com/privacy-and-security/cryptography) in [LocalVault.kt](../frontend/android/app/src/main/java/com/silentscreensyndrome/LocalVault.kt). On iOS [LocalVault.swift](../frontend/ios/SilentScreenSyndrome/LocalVault.swift) uses [CryptoKit](https://developer.apple.com/documentation/cryptokit/aes/gcm) and a [device-only Keychain item](https://developer.apple.com/documentation/security/ksecattraccessibleafterfirstunlockthisdeviceonly) available after first unlock.

The first launch checks existing encrypted values before creating a missing marker. It seals each legacy value, checks the round trip and writes the version marker last. An interrupted migration can resume. The app blocks on an unavailable key or missing native bridge. Keep the phone's app data, unlock it and retry with the correct binary. Do not downgrade a converted installation to a build that reads plain JSON. Uninstalling or clearing storage can lose unsynced work.

Storage keys, including opaque identifiers, remain visible. This adapter does not encrypt exported PDF files, OS backups or server storage. It does not prove erasure of previous disk pages. Check temporary file handling and server encryption separately for SEC-2. Sync sends allowlisted measurements and choices over HTTPS. Audio, transcripts, camera frames, PINs and tokens are excluded from progress payloads and history. Login credentials are handled separately.

## Scheduling and two phones

- Sign-in, a new profile, a completed save, a return to the app and reconnect trigger work. A foreground poll checks for changes every 60 seconds. Concurrent sibling jobs share a version lookup. Saves during an active upload request a further pass. Logout stops scheduled work and invalidates the active owner.
- Android requests a persisted network job with [JobScheduler](https://developer.android.com/reference/android/app/job/JobScheduler) on a [15-minute interval](https://developer.android.com/reference/android/app/job/JobInfo.Builder). iOS requests [background refresh](https://developer.apple.com/documentation/backgroundtasks/bgapprefreshtaskrequest) with an earliest start after 15 minutes. The OS decides when to run. Background restrictions, force-stop, network outages and server startup can delay a pass. PER-4 is a measurement target. A foreground timer cannot guarantee a 60-second background deadline.
- Each profile has its own queue. Permissions reconcile before derived uploads. If permissions diverge, keep only choices allowed on both devices. The latest cloud version is checked again when saving. Sessions, attempts and play rewards merge by identity. The server checks the packet's IDs after insertion, including a break dismissal and duplicate replays. A missing, wrong-child or short receipt leaves the local batch pending. Already acknowledged batches can be compacted.
- A goal plan is one edit. A Doctor appearance is another. A local change uploads when the last confirmed value is still current. When both sides diverge, keep the committed cloud value and log the choice. With no previous confirmation, an existing cloud plan or customised Doctor takes priority. A stale write returns HTTP 409 and the foreground pass reads versions again. This policy avoids relying on phone clocks.
- A completed screening is final for its ID. A shorter draft cannot replace a more advanced one on the server. Separate screening IDs still follow the 30-day reassessment rule. Session and reward history is restored when its revision changes. Derived history remains subject to consent and is fetched by reports. Local-only settings stay on that phone.
- M-05 live facial expression inference is deferred. The current app uses Supabase PostgreSQL. The MongoDB Atlas wording in CON-3, SI-2 and FR-23 still needs supervisor agreement.

## Release order and evidence still needed

1. For an existing database with scheduled goals and the previous migrations including [M-07](../backend/supabase/module-7-intervention.sql), apply [module-8-sync.sql](../backend/supabase/module-8-sync.sql). A clean installation uses the updated [schema.sql](../backend/supabase/schema.sql). The checked plan writer depends on `replace_child_goals_v9`.
2. Deploy the updated backend before rolling out the app. A missing version or receipt endpoint leaves work pending.
3. Install an updated native Android or iOS binary over the previous installation. A Metro reload alone cannot add the native modules. First verify migration with disposable data and a recoverable copy.
4. With approval, run the regression suites and native builds. On two phones check offline starts, abrupt stops, reconnect during upload, missing receipts, a lost response followed by replay, conflicting permissions, account switch, deleted profiles and the battery limit. Measure restart against two seconds, foreground reconnect against 60 seconds, and 100 interrupted uploads against REL-2. Record OS-controlled background runs separately. Check encrypted storage and network traffic before using actual child data.
