# Parent Portal and progress

Open **Parent Portal** from Home and enter the parent PIN. A first-time parent can choose **Add child**. With a profile selected, the portal shows two shortcuts above child settings. The check mark identifies the selected child. Selecting another child switches the destination of those shortcuts, the settings, alerts and sync status.

- **Progress dashboard** shows the child's total stars separately from sessions, minutes and correct answers over the last seven days. Weekly word and daily practice goals show progress against a target. A focus skill has no numerical target, so it appears as text.
- **Weekly reports** opens the report screen for the same child. **View weekly report** also opens it from the dashboard.
- Child settings include goals, baseline screening, consent and doctor customisation. Sync status, account settings and sign-out follow them. Account settings and sign-out are available before adding a child.

## Data and display

`ParentPortalScreen.js`, `PortalProfiles.js` and `PortalActions.js` handle the portal. `DashboardScreen.js` and `ProgressSummary.js` render the progress view. Both use the shared header, line icons and English or Urdu text. Rebuild the icons on Windows with `& .\frontend\scripts\export-auth-icons.ps1`.

`useDashboardStats.js` reads the selected child's local history first. When online it requests the existing report endpoint and merges records by key, preferring local copies. An empty phone waits for the report before displaying zero totals. If the refresh fails, the parent can retry while viewing local results. A local read error has its own retry message. Changing the active profile discards late results from the previous child.

## Checks

The Android phone check covered the English and Urdu portal layout and opening the progress view. Automated checks in `frontend/__tests__/ParentDashboard.test.js` cover profile selection, first use, navigation, Urdu, unavailable storage, slow or failed requests, retries and late responses. The iOS layout still needs a device check.
