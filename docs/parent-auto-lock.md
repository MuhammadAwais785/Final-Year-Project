# Parent Portal auto-lock

## Behaviour

- Leaving the app while Parent Portal or one of its pages is open immediately closes that navigation history. The signed-in account stays on the phone.
- Returning opens a new PIN screen with an explanation in the parent's language. A correct PIN opens the portal home. Back takes the user to the mode selection screen.
- Partly typed PINs, reset passwords and unsaved parent form entries are discarded. Previously saved data and the wrong-PIN counter remain in storage.
- Home, sign-in, child games and calming breaks stay in their normal flow. A temporary inactive event alone does not lock the portal.

## Implementation log

- `useParentAutoLock.js` watches React Native app state. It checks the navigation stack for Parent Portal, PIN and PIN reset. While a protected flow is in the background, the app renders a plain cover.
- `AppNavigator.js` starts a fresh navigation history with Home and PIN. A delayed response from an old PIN or reset screen cannot open the new portal.
- `PinScreen.js` and `pinText.js` use the existing account PIN verification, offline fallback and lockout rules. First-time PIN setup still requires a network connection.
- `ReportsScreen.js` checks that the screen is still open before presenting a delayed report or share sheet. Files already opened in another app remain under that app's control.
- `permissions.js` tracks Android permission prompts. When the prompt pauses Consent, `MainActivity.kt` signals an actual stop so leaving the app still locks the portal.
- **App previews** — Android 13 and newer disable automatic Recents screenshots for this app. On iOS, `SceneDelegate.swift` covers the app window while inactive. These preview changes apply to all screens, including Child Mode, without changing the game route. Older Android versions rely on the React cover, so a system preview can still show an earlier frame.

## Local verification

All 1,203 frontend tests passed across 84 suites, including 11 auto-lock cases in `frontend/__tests__/parentAutoLock.test.js`. These simulate lifecycle events, device permissions and network responses. ESLint found no errors in the changed JavaScript files. Android `:app:compileDebugKotlin` succeeded. Xcode and physical devices were not used.

## Device checks still needed

Use a fresh native build on each platform. A JavaScript refresh alone cannot install the Android activity event or the iOS preview cover.

| Action | Expected result |
| --- | --- |
| Open Reports or Account Settings, switch apps, then return | A new PIN prompt appears. Back goes to Home. |
| Minimize and return quickly, then lock and unlock the phone | Neither path reopens a private page without PIN verification. |
| Repeat in airplane mode after confirming the PIN on this phone | The saved PIN works. Incorrect attempts count toward the existing lockout. |
| Start PIN setup or reset and leave before finishing | Partly entered digits and passwords are cleared. |
| Allow the microphone in Consent, then repeat while leaving the app during the prompt | A normal prompt can finish. Actually leaving the app locks the portal. |
| Leave while a report download is pending | No delayed file viewer or share sheet appears over the PIN prompt. |
| Minimize a game and come back | The parent PIN does not interrupt Child Mode. |
| Inspect Android Recents and the iOS app switcher | Verify preview behaviour on each supported OS version. |
