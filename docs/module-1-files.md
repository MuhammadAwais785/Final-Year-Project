# Silent Screen · Module 1 ki files

SRS ke Chapter 3 mein **FR-1** child profile, **FR-2** baseline screening aur **FR-3** learning goals hain. Welcome, parent account, PIN aur consent in tak pohanchne ke liye istemal hote hain. Yeh list 27 December 2026 ke local code ki hai. File ke naam par click kar ke code khol sakte hain.

## Sab se pehle kya parhein

1. [AppNavigator.js](../frontend/src/navigation/AppNavigator.js) dekhein. Yahan se Welcome, sign in, Child Mode aur PIN se khulne wale parent routes milte hain.
2. [GuidedSetupScreen.js](../frontend/src/modules/m01_onboarding/GuidedSetupScreen.js) mein pehle child ke liye profile → permissions → screening ya skip → goals → Child Mode ya dashboard ka flow dekhein. [setupStore.js](../frontend/src/modules/m01_onboarding/setupStore.js) saved records se agla step nikalta hai.
3. [profiles.js](../frontend/src/api/profiles.js) ko [profileRoutes.js](../backend/src/routes/profileRoutes.js) ke saath parhein. Profile online save hoti hai. Screening aur goals ka local record [syncService.js](../frontend/src/modules/m08_sync/syncService.js) se sync hota hai.
4. Agar sirf kisi aik rule ko badalna ho to neeche shared rules aur database constraints dono dekhein. Mukammal flow aur SRS ki baqi sharaait [audit](srs-audit.md) mein hain.

## Frontend

[`frontend/src/modules/m01_onboarding/`](../frontend/src/modules/m01_onboarding/) ki tamam 80 JavaScript files ko unke kaam ke mutabiq group kiya hai.

| Kaam | Files |
|---|---|
| Welcome aur language | [`WelcomeScreen.js`](../frontend/src/modules/m01_onboarding/WelcomeScreen.js), [`useWelcomeFlow.js`](../frontend/src/modules/m01_onboarding/useWelcomeFlow.js), [`welcomeStore.js`](../frontend/src/modules/m01_onboarding/welcomeStore.js), [`welcomeText.js`](../frontend/src/modules/m01_onboarding/welcomeText.js) |
| Sign in, signup, OTP aur password reset | [`LoginScreen.js`](../frontend/src/modules/m01_onboarding/LoginScreen.js), [`useAuthForm.js`](../frontend/src/modules/m01_onboarding/useAuthForm.js), [`validateAuth.js`](../frontend/src/modules/m01_onboarding/validateAuth.js), [`AuthHeader.js`](../frontend/src/modules/m01_onboarding/AuthHeader.js), [`AuthControls.js`](../frontend/src/modules/m01_onboarding/AuthControls.js), [`authStore.js`](../frontend/src/modules/m01_onboarding/authStore.js), [`authText.js`](../frontend/src/modules/m01_onboarding/authText.js), [`useRegistrationKeyboard.js`](../frontend/src/modules/m01_onboarding/useRegistrationKeyboard.js), [`AccountSettingsScreen.js`](../frontend/src/modules/m01_onboarding/AccountSettingsScreen.js) |
| Home aur Parent Portal | [`HomeScreen.js`](../frontend/src/modules/m01_onboarding/HomeScreen.js), [`homeText.js`](../frontend/src/modules/m01_onboarding/homeText.js), [`ParentPortalScreen.js`](../frontend/src/modules/m01_onboarding/ParentPortalScreen.js), [`PortalActions.js`](../frontend/src/modules/m01_onboarding/PortalActions.js), [`PortalProfiles.js`](../frontend/src/modules/m01_onboarding/PortalProfiles.js), [`portalText.js`](../frontend/src/modules/m01_onboarding/portalText.js) |
| Parent PIN | [`PinScreen.js`](../frontend/src/modules/m01_onboarding/PinScreen.js), [`PinHeader.js`](../frontend/src/modules/m01_onboarding/PinHeader.js), [`PinKeypad.js`](../frontend/src/modules/m01_onboarding/PinKeypad.js), [`ResetPinScreen.js`](../frontend/src/modules/m01_onboarding/ResetPinScreen.js), [`pinStore.js`](../frontend/src/modules/m01_onboarding/pinStore.js), [`pinLock.js`](../frontend/src/modules/m01_onboarding/pinLock.js), [`pinText.js`](../frontend/src/modules/m01_onboarding/pinText.js) |
| Pehli dafa setup aur resume | [`GuidedSetupScreen.js`](../frontend/src/modules/m01_onboarding/GuidedSetupScreen.js), [`SetupViews.js`](../frontend/src/modules/m01_onboarding/SetupViews.js), [`useSetupEntry.js`](../frontend/src/modules/m01_onboarding/useSetupEntry.js), [`useGuidedSetup.js`](../frontend/src/modules/m01_onboarding/useGuidedSetup.js), [`setupStore.js`](../frontend/src/modules/m01_onboarding/setupStore.js), [`setupText.js`](../frontend/src/modules/m01_onboarding/setupText.js) |
| FR-1 · Add, select, edit aur delete | [`ChildProfileScreen.js`](../frontend/src/modules/m01_onboarding/ChildProfileScreen.js), [`ChildProfileForm.js`](../frontend/src/modules/m01_onboarding/ChildProfileForm.js), [`ChildPicker.js`](../frontend/src/modules/m01_onboarding/ChildPicker.js), [`ManageChildScreen.js`](../frontend/src/modules/m01_onboarding/ManageChildScreen.js), [`useManageChild.js`](../frontend/src/modules/m01_onboarding/useManageChild.js), [`validateChildProfile.js`](../frontend/src/modules/m01_onboarding/validateChildProfile.js), [`LanguagePreview.js`](../frontend/src/modules/m01_onboarding/LanguagePreview.js), [`childDataStore.js`](../frontend/src/modules/m01_onboarding/childDataStore.js), [`childProfileText.js`](../frontend/src/modules/m01_onboarding/childProfileText.js) |
| Permissions aur mic | [`ConsentScreen.js`](../frontend/src/modules/m01_onboarding/ConsentScreen.js), [`ChildConsentGate.js`](../frontend/src/modules/m01_onboarding/ChildConsentGate.js), [`consentStore.js`](../frontend/src/modules/m01_onboarding/consentStore.js), [`consentText.js`](../frontend/src/modules/m01_onboarding/consentText.js), [`microphoneAccess.js`](../frontend/src/modules/m01_onboarding/microphoneAccess.js) |
| FR-2 · Screening shuru karna, pause aur save | [`BaselineScreen.js`](../frontend/src/modules/m01_onboarding/BaselineScreen.js), [`useBaselineSession.js`](../frontend/src/modules/m01_onboarding/useBaselineSession.js), [`baseline.js`](../frontend/src/modules/m01_onboarding/baseline.js), [`baselineStore.js`](../frontend/src/modules/m01_onboarding/baselineStore.js), [`baselineChecklist.js`](../frontend/src/modules/m01_onboarding/baselineChecklist.js), [`ManualChecklist.js`](../frontend/src/modules/m01_onboarding/ManualChecklist.js), [`BaselinePicture.js`](../frontend/src/modules/m01_onboarding/BaselinePicture.js), [`baselineText.js`](../frontend/src/modules/m01_onboarding/baselineText.js) |
| FR-2 · Voice screening | [`SpeechScreening.js`](../frontend/src/modules/m01_onboarding/SpeechScreening.js), [`speechChecklist.js`](../frontend/src/modules/m01_onboarding/speechChecklist.js), [`baselineRecognizer.js`](../frontend/src/modules/m01_onboarding/baselineRecognizer.js), [`baselineScoring.js`](../frontend/src/modules/m01_onboarding/baselineScoring.js), [`speechScreeningText.js`](../frontend/src/modules/m01_onboarding/speechScreeningText.js) |
| FR-2 · Result aur history | [`BaselineResultView.js`](../frontend/src/modules/m01_onboarding/BaselineResultView.js), [`BaselineComparison.js`](../frontend/src/modules/m01_onboarding/BaselineComparison.js), [`SpeechResultCards.js`](../frontend/src/modules/m01_onboarding/SpeechResultCards.js), [`useBaselineHistory.js`](../frontend/src/modules/m01_onboarding/useBaselineHistory.js), [`baselineAnalysis.js`](../frontend/src/modules/m01_onboarding/baselineAnalysis.js), [`speechMap.js`](../frontend/src/modules/m01_onboarding/speechMap.js), [`baselineResultText.js`](../frontend/src/modules/m01_onboarding/baselineResultText.js) |
| FR-3 · Goals screen, schedule aur review | [`GoalsScreen.js`](../frontend/src/modules/m01_onboarding/GoalsScreen.js), [`GoalCard.js`](../frontend/src/modules/m01_onboarding/GoalCard.js), [`GoalSchedule.js`](../frontend/src/modules/m01_onboarding/GoalSchedule.js), [`GoalReviewNotice.js`](../frontend/src/modules/m01_onboarding/GoalReviewNotice.js), [`PracticeSkillPicker.js`](../frontend/src/modules/m01_onboarding/PracticeSkillPicker.js), [`useGoalEditor.js`](../frontend/src/modules/m01_onboarding/useGoalEditor.js), [`goalsText.js`](../frontend/src/modules/m01_onboarding/goalsText.js), [`goalScheduleText.js`](../frontend/src/modules/m01_onboarding/goalScheduleText.js) |
| FR-3 · Targets, rules aur progress | [`goals.js`](../frontend/src/modules/m01_onboarding/goals.js), [`goalRules.js`](../frontend/src/modules/m01_onboarding/goalRules.js), [`goalPlan.js`](../frontend/src/modules/m01_onboarding/goalPlan.js), [`goalsStore.js`](../frontend/src/modules/m01_onboarding/goalsStore.js), [`goalHistory.js`](../frontend/src/modules/m01_onboarding/goalHistory.js), [`goalMilestone.js`](../frontend/src/modules/m01_onboarding/goalMilestone.js) |

### Frontend mein folder se bahar

Yeh files doosre modules bhi istemal karte hain. List mein Module 1 ke aham connections hain.

| Kaam | Files |
|---|---|
| Navigation aur parent lock | [`AppNavigator.js`](../frontend/src/navigation/AppNavigator.js), [`useParentAutoLock.js`](../frontend/src/navigation/useParentAutoLock.js) |
| Account, active child aur language | [`AuthContext.js`](../frontend/src/context/AuthContext.js), [`ChildProfileContext.js`](../frontend/src/context/ChildProfileContext.js), [`LanguageContext.js`](../frontend/src/context/LanguageContext.js) |
| Network requests | [`client.js`](../frontend/src/api/client.js), [`auth.js`](../frontend/src/api/auth.js), [`profiles.js`](../frontend/src/api/profiles.js), [`games.js`](../frontend/src/api/games.js), [`interventions.js`](../frontend/src/api/interventions.js) |
| App settings aur permissions | [`constants.js`](../frontend/src/utils/constants.js), [`helpers.js`](../frontend/src/utils/helpers.js), [`permissions.js`](../frontend/src/utils/permissions.js) |
| Doctor ki awaaz aur speech recognition | [`doctorVoice.js`](../frontend/src/modules/m02_avatar/doctorVoice.js), [`useDoctorVoice.js`](../frontend/src/modules/m02_avatar/useDoctorVoice.js), [`index.js`](../frontend/src/modules/m04_speech_ai/index.js), [`appRecognizer.js`](../frontend/src/modules/m04_speech_ai/appRecognizer.js) |
| Pictures, colours aur sounds | [`objectNamingContent.js`](../frontend/src/modules/m03_games/objectNamingContent.js), [`colourContent.js`](../frontend/src/modules/m03_games/colourContent.js), [`soundContent.js`](../frontend/src/modules/m03_games/soundContent.js) |
| Goals ke mutabiq practice aur completed rounds | [`practiceFocus.js`](../frontend/src/modules/m03_games/practiceFocus.js), [`SpeechGameScreen.js`](../frontend/src/modules/m03_games/SpeechGameScreen.js), [`RoundSummary.js`](../frontend/src/modules/m03_games/RoundSummary.js), [`sessionStore.js`](../frontend/src/modules/m03_games/sessionStore.js) |
| Offline queue, restore aur sync | [`ChildSyncCard.js`](../frontend/src/modules/m08_sync/ChildSyncCard.js), [`pendingSync.js`](../frontend/src/modules/m08_sync/pendingSync.js), [`syncService.js`](../frontend/src/modules/m08_sync/syncService.js), [`useOfflineSync.js`](../frontend/src/modules/m08_sync/useOfflineSync.js) |
| Dashboard, reports aur cached PDF ki safai | [`DashboardScreen.js`](../frontend/src/modules/m09_dashboard/DashboardScreen.js), [`useDashboardStats.js`](../frontend/src/modules/m09_dashboard/useDashboardStats.js), [`dashboardStats.js`](../frontend/src/modules/m09_dashboard/dashboardStats.js), [`ProgressSections.js`](../frontend/src/modules/m09_dashboard/ProgressSections.js), [`weeklyReport.js`](../frontend/src/modules/m10_reports/weeklyReport.js), [`reportCache.js`](../frontend/src/modules/m10_reports/reportCache.js) |

App ka entry point [App.js](../frontend/App.js) hai. Common UI [components](../frontend/src/components/) mein hai. [Metro](../frontend/metro.config.js) shared rules ka folder mobile bundle ko deta hai.

## Backend

[server.js](../backend/src/server.js) se routes shuru hote hain. Profile ki requests `/api/profiles` aur parent account ki requests `/api/auth` se guzarti hain.

| Kaam | Files |
|---|---|
| Parent account, OTP, password aur PIN | [`authRoutes.js`](../backend/src/routes/authRoutes.js), [`authController.js`](../backend/src/controllers/authController.js), [`Guardian.js`](../backend/src/models/Guardian.js), [`authEmail.js`](../backend/src/services/authEmail.js), [`pendingRegistrations.js`](../backend/src/services/pendingRegistrations.js), [`parentPin.js`](../backend/src/services/parentPin.js) |
| Child profile aur consent | [`profileRoutes.js`](../backend/src/routes/profileRoutes.js), [`ownedChild.js`](../backend/src/middleware/ownedChild.js), [`ChildProfile.js`](../backend/src/models/ChildProfile.js), [`ConsentRecord.js`](../backend/src/models/ConsentRecord.js) |
| Baseline save, history aur 20 task IDs | [`Baseline.js`](../backend/src/models/Baseline.js), [`speechBaseline.js`](../backend/src/models/speechBaseline.js), [`speechTasks.json`](../backend/src/models/speechTasks.json) |
| Learning goals save aur valid prompts | [`ChildGoal.js`](../backend/src/models/ChildGoal.js), [`skillPrompts.json`](../backend/src/models/skillPrompts.json) |
| App aur server ke shared rules | [`childProfilePolicy.js`](../backend/src/shared/childProfilePolicy.js), [`baselinePolicy.js`](../backend/src/shared/baselinePolicy.js), [`goalPolicy.js`](../backend/src/shared/goalPolicy.js), [`goalProgress.js`](../backend/src/shared/goalProgress.js) |
| Auth, rate limit, database aur errors | [`auth.js`](../backend/src/middleware/auth.js), [`rateLimit.js`](../backend/src/middleware/rateLimit.js), [`security.js`](../backend/src/middleware/security.js), [`db.js`](../backend/src/config/db.js), [`errorHandler.js`](../backend/src/middleware/errorHandler.js), [`httpError.js`](../backend/src/utils/httpError.js) |
| Child avatar aur derived data hatana | [`avatarValidator.js`](../backend/src/services/avatarValidator.js), [`StressSummary.js`](../backend/src/models/StressSummary.js), [`BreakEvent.js`](../backend/src/models/BreakEvent.js) |
| Practice history, progress aur report ke connections | [`gameRoutes.js`](../backend/src/routes/gameRoutes.js), [`reportRoutes.js`](../backend/src/routes/reportRoutes.js), [`Session.js`](../backend/src/models/Session.js), [`Attempt.js`](../backend/src/models/Attempt.js), [`GameProgress.js`](../backend/src/models/GameProgress.js), [`analyticsService.js`](../backend/src/services/analyticsService.js), [`practiceSkills.js`](../backend/src/services/practiceSkills.js) |

### Database

[backend/supabase/schema.sql](../backend/supabase/schema.sql) mein `guardians`, `child_profiles`, `consent_records`, `baselines` aur `child_goals` hain. Goal progress ke liye `sessions` aur `attempts` bhi lagte hain. Profile limit ka trigger aur `replace_child_goals_v9` isi schema mein hain. Is checkout mein v7, v8 aur v9 ki alag SQL files nahi milin. Is refactor ke liye SQL chalane ki zaroorat nahi hai.

## Refactor mein kya hua

- `LoginScreen.js` mein form ki UI hai. `useAuthForm.js` requests, resend, double tap, errors aur mode change sambhalta hai. `validateAuth.js` mein email aur password ki repeat hoti validation ek jagah hai.
- Profile ke liye age 3–7, 30 characters, English ya Urdu aur 5 profiles ki limit `childProfilePolicy.js` mein hain. Edit aur delete mein owner aur profile version milane ka code aik jagah hai.
- `baselinePolicy.js` mein 3 attempts, 30 din ka waqfa aur voice scoring hai. Manual aur voice screening ke answers save hone ke baad agla step aik hi function nikalta hai. Manual scoring purane records ke mutabiq hai.
- `goalPlan.js` tay karta hai ke goal edit ho sakta hai ya close ya renew ho raha hai. Card aur schedule aik hi faisla dikhate hain.
- Consent ki history newest version se shuru hoti hai. Route isi list se latest permission deta hai. Dobara wohi version save karne par bhi extra lookup bach jata hai.

### Dead code ka faisla

- Frontend mein `refreshSession` aur `purgeChildDerivedData` ko app, scripts aur tests mein koi call nahi karta tha. Dono wrappers hata diye. Server par refresh aur consent data delete karne ke routes barqarar hain.
- Sirf apni file mein istemal hone wale helpers aur constants ke ghair zaroori exports hataye. Misal ke taur par `registrationOffset`, `originalProgress` aur model ke `toResponse` functions ka andarooni kaam barqarar hai.
- `ManualChecklist.js` purani adhoori screening resume karti hai. `pinStore.js` ke legacy records aur sync ke restore functions bhi istemal hote hain. Koi poori screen ya file delete nahi ki.

### Jaanch ki had

Imports, direct aur indirect references, existing test files aur Git diff parhe gaye. Is refactor ke baad tests, build, phone aur live service nahi chalaye. Pichlay test results purane code ke hain. Agli jaanch ke liye [signup](../frontend/__tests__/LoginScreen.test.js), [guided setup](../frontend/__tests__/guidedSetup.test.js), [voice screening](../frontend/__tests__/speechScreening.test.js), [goals](../frontend/__tests__/advancedGoals.test.js) aur [backend API](../backend/__tests__/api.test.js) ke cases relevant hain.
