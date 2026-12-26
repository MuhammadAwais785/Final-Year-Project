# Parent Portal and progress

Open **Parent Portal** from Home and enter the parent PIN. A first-time parent can choose **Add child**. With a profile selected, the portal shows two shortcuts above child settings. The check mark identifies the selected child. Selecting another child switches the destination of those shortcuts, the settings, alerts and sync status.

- **Progress dashboard** shows the child's total stars separately from sessions, minutes and correct answers over the last seven days. Weekly word and daily practice goals show progress against a target. A focus skill has no numerical target, so it appears as text.
- **Weekly reports** opens the report screen for the same child. **View weekly report** also opens it from the dashboard.
- Child settings include goals, baseline screening, consent and doctor customisation. Sync status, account settings and sign-out follow them. Account settings and sign-out are available before adding a child.

## Parent screens

All eight destinations use `components/ParentPage.js` for the round back button, safe area, scrollable content and shared card styles. English and Urdu follow the parent’s language. Profile names keep their own script.

- **Add child** has an illustrated introduction, a name field, ages 3–7 and the child's game language. Saving a new profile selects it and opens permissions if the child has no consent record.
- **Learning goals** shows the selected child and goal count. Parents can type a target or use plus and minus. The editor accepts Western and Urdu digits. A read failure offers a retry before editing. A parent can keep up to five goals.
- **Baseline screening** shows one of ten illustrations from the bundled `assets/images/baseline.png` sheet. `BaselinePicture.js` maps task IDs to its two rows of five pictures. The parent sees the attempt, completion percentage and answer in the child's language. The last unsuccessful attempt is labelled **Not yet**. Each response must save before the screen advances. A failed save leaves the current picture available for retry. **Save and continue later** resumes on the same task. The existing 30-day interval still applies after completion.
- **Consent & permissions** separates the microphone, camera and summary switches. The screen explains which switches depend on each other and requests the parent PIN before saving.
- **Doctor customisation** previews the name and selected background as the parent edits. Colour choices include swatches.
- **Account settings** separates guardian details, password changes and permanent deletion. Each password has its own visibility control. Errors appear beside the relevant field.
- **Progress dashboard** and **Weekly reports** share the goal rows and progress bars in `ProgressSections.js`. Reports switch among 7, 14 and 30 days using the loaded records. The summary follows the selected period. Current goals always use today’s practice and the last seven days of words. A local summary is available offline. PDF generation requires internet.

When parents save goals, save doctor settings or pause a screening, the portal shows a short confirmation for that child. Sync status separately indicates whether changes have reached the server.

## Practice charts

Open **Parent Portal → Progress dashboard** for a seven-day bar chart. Choose **Sessions**, **Minutes** or **Correct** to change the measure. Tap a date or use the arrows to read its value. The most recent day with practice is selected first. Screen reader users can adjust the chart one day at a time. The Urdu view places earlier dates on the right.

Open **View weekly report** for a line graph. Switching between **7 days**, **14 days** and **30 days** keeps the selected measure and reuses the loaded history. The dashboard shows lifetime stars. The report shows stars credited from completed games in the selected period. Partial games still contribute their recorded practice.

Both screens show a ring with the percentage of correct answers across all recorded answers. The report also shows the counts and percentages for each game. A dash means there are no answers to score. A recorded set with no correct answers shows 0%.

`practiceStats.js` groups sessions by their local finish date and fills gaps with zero activity. The reporting window rolls back from the current time. A session in the first partial day can add an extra date to the axis. `PracticeChart.js`, `TrendPlot.js` and `AnswerChart.js` draw the same records offline with React Native views. The charts appear inside the app. PDF layout is still handled by the server.

## Baseline results and comparison

Finishing a screening opens **Baseline results** immediately. Parents can return through **Parent Portal → Baseline screening** or **Progress dashboard → Baseline progress → View results**. The latest score, date, word outcomes, attempts and category totals stay readable during the 30-day waiting period. The screen includes the next available date and local time. Once eligible, parents can start another screening or resume a saved one.

The score is the rounded percentage of attempted pictures the parent recorded as named. A skipped picture is excluded. Skipping everything leaves the screening unscored. These are parent observations of a naming activity. They do not establish a diagnosis.

The two latest completed screenings appear together. A change from 40% to 70% is an increase of 30 percentage points. The comparison flags differences in attempted pictures and withholds the difference when scores are unavailable or checklists differ. Older dates and scores appear below the latest word details. The first result has no comparison yet.

`baselineStore.js` reads the older single result and keeps a dated history for each child. The existing profile API supplies previously synced results. Sync merges completions by screening ID, retains local drafts and sends pending results oldest first. Results that were overwritten before reaching the server cannot be restored. This feature needs no backend schema change.

## Data and display

`ParentPortalScreen.js`, `PortalProfiles.js` and `PortalActions.js` handle the portal. `DashboardScreen.js` and `ProgressSummary.js` render the progress view. Both use the shared header, line icons and English or Urdu text. Rebuild the icons on Windows with `& .\frontend\scripts\export-auth-icons.ps1`.

The dashboard and reports share `useProgressRecords` in `useDashboardStats.js`. It reads the selected child's local history first. When online it requests the existing report endpoint and merges records by key, preferring local copies. An empty phone waits for the report before displaying zero totals. If the refresh fails, the parent can retry while viewing local results. A local read error has its own retry message. Changing the active profile discards late results from the previous child.

## Checks

`practiceCharts.test.js` covers chart values, time boundaries, partial games, missing answers, metric changes, date selection, Urdu orientation and screen reader adjustments. `ParentPortalAndReports.test.js` also checks that switching report periods keeps the selected measure without a second fetch.

The Android phone check covered the English and Urdu portal layout and opening the progress view. Automated checks in `frontend/__tests__/ParentDashboard.test.js` cover profile selection, first use, navigation, Urdu, unavailable storage, slow or failed requests, retries and late responses. The iOS layout still needs a device check.

The parent screen tests cover input validation, right-to-left layout, double taps, retry after a failed baseline save, period changes, offline reports and automatic locking on return from settings. For visual review, check both languages on a small phone with larger text. Verify permission prompts and PDF opening with a test account on a device.

`baselineHistory.test.js`, `BaselineScreen.test.js`, `ParentDashboard.test.js` and `parentAutoLock.test.js` cover scoring, the 30-day boundary, history restoration, retries, switching profiles, results navigation and PIN protection. A device check with two real synced screenings remains outstanding.
