# Module 7 · Breaks, recovery and parent check-ins

**28 December 2026 · Local implementation, pending verification**

The current app supports parent-selected sounds, breathing and manual breaks. The automatic branch requires a separate evaluated expression model in M-05. The camera currently supplies no such estimate. Head direction, eye opening, smiling, missing faces, microphone activity and wrong answers cannot substitute for that signal. The feature cannot diagnose a child's emotional state.

See [the child and parent flow](../frontend/src/modules/m07_intervention/BREAK_FLOW.md).

## Decisions for Chapter 3

- FR-19, FR-20 and UC-17 use two independent observation windows. Each high window currently needs at least three valid samples over eight seconds in ten, with scores of at least 0.65. M-05 rejects confidence below 0.70 and interrupts the series at a 900 ms gap. These provisional values need evaluation. The three-second response target starts when the first sustained window qualifies.
- UC-17 allows normal pacing after recovery. FR-20 and BR-28 require an easy first activity. The app offers three level-one prompts before the paused round. With no fresh reading, the child may choose to continue or leave. The app records unknown. A high final reading ends play gently. Only a second sustained window during the break qualifies for FR-21 and UC-20.
- UC-17 mentions a general break notice. FR-21 and BR-31 reserve the quiet check-in for sustained readings. The Dashboard records ordinary breaks. The parent gets an alert only for a qualifying episode. Five minutes per child is the provisional grouping interval. Every episode retains its own time and activity.
- The lock screen carries a generic check-in recommendation and an opaque event ID. Activity, time and the child's name appear after PIN verification. The app has no switch to suppress qualifying in-app alerts. OS permission, a valid account session and sharing consent govern remote delivery.

## Deployment order

1. On an existing Supabase project, apply [module-7-intervention.sql](../backend/supabase/module-7-intervention.sql) before deploying the API. Fresh installs use [schema.sql](../backend/supabase/schema.sql). The migration adds nullable history fields, device registrations and queue functions. Old rows have no recovery evidence and never trigger a push.
2. Deploy the Node API. Keep all private keys in the server's secret environment. If no provider is configured, the Parent Portal remains the notification channel. The normal API process starts a worker that claims due jobs immediately on new submissions and every 30 seconds while running. A sleeping server cannot process retries until it wakes.
3. Configure each platform you use, then rebuild the native app. A Metro reload alone cannot add the new native modules. Sign in and open **Parent Portal → Parent notifications**. Allow quiet reminders on the parent's device. The portal refreshes a previously registered device on entry. A successful registration only confirms the API saved the channel.
4. Enable camera monitoring and derived sharing only with the parent's agreement. Without sharing, saved check-ins stay on the child's phone behind the PIN. Without connectivity, eligible records wait for M-08. Manual breaks always stay local.

## Android

Register the package `com.silentscreensyndrome` and place the Android client configuration at `frontend/android/app/google-services.json`. The Google Services plugin is conditional so installations without this file can still use the portal. Follow [Firebase Android setup](https://firebase.google.com/docs/android/setup) and [FCM client setup](https://firebase.google.com/docs/cloud-messaging/android/get-started). The service processes [FCM data messages](https://firebase.google.com/docs/cloud-messaging/android/receive) and requests a low-importance channel without vibration or sound.

Enable the Firebase Cloud Messaging API and configure a sender with permission for that project. The API reads `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL` and `FCM_PRIVATE_KEY` for [HTTP v1 authentication](https://firebase.google.com/docs/cloud-messaging/auth-server). Keep service account credentials off the phone.

## iOS

Use a registered bundle ID and signing team in Xcode. The project still has a template bundle ID. Add the Push Notifications capability and a matching provisioning profile as described in [Apple's APNs registration guide](https://developer.apple.com/documentation/usernotifications/registering-your-app-with-apns). The client requests alerts only. The server omits the sound field.

For [APNs token authentication](https://developer.apple.com/documentation/usernotifications/establishing-a-token-based-connection-to-apns) configure `APNS_TEAM_ID`, `APNS_KEY_ID`, `APNS_PRIVATE_KEY` and `APNS_BUNDLE_ID` on the server. Set `APNS_ENVIRONMENT=production` for production tokens. Other values use the development endpoint. Both providers accept multiline PEM values or escaped newlines in the server environment.

## What the history means

The app saves the activity, session reference, start and end, breathing and media progress, last played sound and recovery category. When a saved round is available the detail includes its turns and stars. The parent can see when a break ended early. No frame, clip, voice recording or transcript enters this data flow. A parent dismissal hides the group from the portal and leaves the history intact.

The queue leases each job for two minutes. Failed attempts retry after 30, 60 and 120 seconds. A service accepting a push does not establish delivery or reading. A grouped row points to the first notification. The provider may time out after accepting a request. Notification identifiers help collapse retries. The portal remains available after failure, denial or missing configuration. The device registration expires with the account token and the worker checks the token version and current sharing consent.

## Verification still needed

- With controlled inputs, check stale, missing and low-confidence readings, one final high reading, two independent high windows, backgrounding, camera-off and a second interruption during easy play. Confirm no false alerts when using the current camera alone.
- On a phone check the three-second transition, retained rewards, audio levels, microphone release, local history, preview cancellation and easy return. Check both languages and large text.
- On a staging database check duplicate submissions, siblings, two phones, dismissal during upload, offline reconnection, deleted profiles, revoked consent and a worker restart. Verify that legacy rows and manual breaks produce no notification.
- With configured devices check foreground, background and cold-start taps, PIN protection, denied OS permission, quiet delivery, logout, token expiry and notification grouping. Record provider acceptance separately from actual phone delivery.
