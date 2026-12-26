# Silent Screen welcome and app icon

## First visit

A signed-out parent sees three illustrated pages about speaking together, playing short games and reviewing progress. **Next** moves forward. Swipe horizontally across the picture or use the arrow to go back. Android Back also returns to the previous page. The language switch keeps the current page, reverses the controls for Urdu and carries the choice into the account form.

**Skip intro** opens sign-in. The last page offers **Create account** and **Sign in**, each opening the corresponding form. **View introduction** on the sign-in screen replays the pages. A restored session goes straight to the existing home flow.

## Create account with the keyboard open

The keyboard’s **Next** key moves from name to email, then to password and confirm password. **Done** closes the keyboard. The parent still taps **Send verification code** to submit. The form shows all four inputs together when they fit. On a small screen it prioritises the active field and its label.

`useRegistrationKeyboard.js` uses the measured field positions and the visible scroll area. It recalculates after the keyboard resizes or a validation message changes the form height. The keyboard checks in `LoginScreen.test.js` cover both English and Urdu.

## Implementation notes

- `BackButton.js` shows a rounded chevron inside a 44 dp circle with a 48 dp touch target. The button sits at the top left in English and the top right in Urdu. Welcome pages two and three, parent headers and the PIN screen share this control. Registration and password recovery return to sign-in. Email verification returns to the registration form.
- `AppNavigator.js` waits for session and introduction state before showing account forms. The loading screen uses the app mark without adding a timer.
- `WelcomeScreen.js` and `welcomeText.js` contain the layout, swipe controls, reduced-motion support and English and Urdu copy. The three illustrations in `frontend/src/assets/welcome` ship with the app.
- `useWelcomeFlow.js` and `welcomeStore.js` remember a single device preference, `@silent_screen/welcome_seen`. Closing partway through a first visit keeps the introduction available. Skipping, selecting an account action or restoring an existing session completes it. Signing out preserves the preference. If saving fails, the parent can still continue.
- `AppLogo.js` displays the same speech bubble, voice bars and star on the loading, introduction, authentication and home screens. Android and iOS use **Silent Screen** as the display name. The app identifier stays unchanged.
- The editable mark is `frontend/android/app/src/main/res/drawable/silent_mark.xml`. On Windows, run `& .\frontend\scripts\export-brand.ps1` from the project root to regenerate the in-app PNG, legacy Android launcher icons and iOS images. Rebuild the native app to update the installed launcher icon and name.
- Android adaptive icons use `drawable-v26/silent_foreground.xml` to keep the star and speech bubble inside round masks. Transparent cutouts keep the voice bars visible when a supported launcher applies a monochrome theme.

## Verification

The device preview used Metro on an existing Android debug installation. On the itel C671L, the initial layout pushed controls below the picture. Using the installed React Native version's `StyleSheet.absoluteFill` keeps the illustration inside its allocated area. The updated phone preview showed the picture, text, page indicator and actions together. The final page displayed both account choices.

The Android debug APK was rebuilt and installed over the existing app on the itel C671L. Its launcher entry uses **Silent Screen** and the adaptive icon. The installed APK matched the local build and opened to sign-in on a cold start. The home screen appearance still needs a visual check on the device.

All ten legacy Android launcher PNGs and nine iOS app icons passed the size checks. The iOS icons also passed the opaque background check. The iOS launcher and launch screen still need a native build and device check.

## Parent sign-in design

See the [Android sign-in preview](design/previews/sign-in-android.png) from the itel C671L. The logo and language switch share the top row. A locally bundled illustration leaves room for the greeting. Urdu mirrors the composition. With larger text, the greeting moves above the picture.

- `AuthHeader.js` and `authText.js` control the artwork, language and greeting. The picture is decorative. All words are real text.
- `AuthControls.js` and `LoginScreen.js` use one white panel for sign-in, registration, verification and password recovery. Password visibility is controlled from within the password field. Login uses a password prompt and registration retains the minimum length hint.
- `TextField.js`, `LanguageToggle.js` and `ActionButton.js` provide opt-in styles for this flow. The local line icons can be rebuilt with `frontend/scripts/export-auth-icons.ps1` on Windows.

The Android check covered the empty English form, inline errors and the Urdu registration layout. Tests also cover switching languages without losing an entered email, password visibility and larger text on a narrow phone. The iOS layout and live account requests still need a device check.

## Home and Parent PIN

See the [Home screen](design/previews/home-android.png) and [Parent PIN screen](design/previews/parent-pin-android.png) on the itel C671L.

- `HomeScreen.js` and `homeText.js` show two illustrated choices. The entire card is a single button. With no child profile, the child card explains how to add one in Parent Portal. With multiple profiles, Start opens the existing child picker.
- The two pictures in `frontend/src/assets/home` ship with the app. Urdu mirrors them and keeps the text on the right. Larger text moves above the artwork when the card is too narrow.
- `PinScreen.js` and `PinKeypad.js` keep the number pad in the same order in both languages. The layout receives only the number of entered digits. The space above the dots shows instructions, verification status or a warning. The lock artwork is generated by `frontend/scripts/export-brand.ps1`.
- A new PIN still needs a connection. The previous offline verification, lockout, consent and recovery rules still apply.

## Forgot PIN

**Forgot PIN?** opens the [Reset Parent PIN form](design/previews/reset-pin-android.png). Enter the account password, enter the new four-digit PIN twice and choose **Update PIN**. An internet connection is required. The eye button reveals only the account password. Submitting hides it again.

The password and PIN fields show validation errors beside the affected field. A connection failure replaces the internet reminder with a retry message. The parent portal opens after the server confirms the reset.

`ResetPinScreen.js` shares the back button and shield in `PinHeader.js` with PIN entry, and the password visibility control in `AuthControls.js` with sign-in. The Android preview shows the empty form. The automated checks use a test store for PIN updates.
