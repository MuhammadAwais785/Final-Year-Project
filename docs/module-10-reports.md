# M-10 · Progress reports

28 December 2026 · Local implementation and source review. Automated cases were updated. No tests, builds or device checks were run for this change.

## Parent flow

1. Open **Parent Portal → Progress reports** after the PIN. Choose a child and the last 7, 14 or 30 days. The 30-day option is a rolling monthly summary.
2. Choose sections and the language for the PDF and summary. This does not change the app language. Mood starts off. A reminder explains what it includes. A change in recorded consent clears the selection and invalidates a sensitive draft.
3. Tap **Generate PDF Report**. With no practice in the window, try a longer period. An incomplete-data notice means the file covers the available records. After syncing, generate a new report for an updated snapshot.
4. Inspect the actual PDF page by page. Tap to enlarge a page. **Edit report** returns to the selection. Regenerating uses the current selection.
5. Choose **Save PDF**, **WhatsApp**, **Email**, **Print** or **Share PDF**. The parent selects the recipient or destination. On iOS select WhatsApp in the system share sheet. A separate **Share Summary** button sends short text and appears when activity and words are selected.

## What the numbers mean

- Sessions finish inside the selected rolling interval. The first and last calendar dates can be partial days. Active time excludes recorded breaks. Older games can have missing time. Touch and balloon games count towards play time, sessions and stars only.
- Each scored question counts once in accuracy. An accepted answer without a speech score cannot raise or lower it. Clarity is the mean of available scored tries for the word, including retries. A dash means there is no measurement. Practice history describes observations and cannot establish a diagnosis.
- English and Urdu labels appear together. The language column identifies the practice language. The report groups results by word and practice language. First mastery is counted once across activities using the dashboard rule. Standalone sounds do not count as words.
- The first completed game level is compared with the current level for that game. Screening change uses percentage points only when checklist versions, tasks and attempted items match. Goal progress uses the plan's own dates. The report window filters earned milestones.
- The mood section uses recorded labelled observations and linked breaks. It needs permission for local audio, camera and derived syncing. Online report reads also check the server record. An offline phone uses its last saved consent until it learns about changes. The deferred M-05 expression model still limits live readings. A head turn never supplies a mood label.

## Implementation decisions

- Chapter 3 FR-27 to FR-29, UC-27 to UC-29 and the detailed BR-39 to BR-41 govern the workflow. The FR tables reference different rule numbers. The explicit section selection and privacy rules take priority over automatically including every section. Individual scores remain on the parent dashboard. Files show per-word averages, session summaries and selected sections. There are no raw recordings, camera frames, transcripts, PINs or contact lists in the export.
- [Report data](../frontend/src/modules/m10_reports/reportData.js) uses the dashboard snapshot, the latest cloud rows and M-08's paged archive. An archive version change requests a one-time refresh of compact word totals at the next full sync. Pending local records take priority. Invalid rows detected during preparation are skipped and their count is shown. The app does not create an external incident report.
- [Page layout](../frontend/src/modules/m10_reports/reportLayout.js) uses A4 points, the existing Silent Screen mark, Plus Jakarta Sans and Noto Nastaliq Urdu. [Sections](../frontend/src/modules/m10_reports/reportPages.js) control tables and charts. Native Android and iOS renderers create the file in the app cache and read one preview page at a time. The legacy server PDF endpoint still has ASCII limitations. The mobile PDF flow does not call that endpoint.
- [Report history](../frontend/src/modules/m10_reports/reportCache.js) keeps up to 100 generation and sharing events per profile in protected local storage, with action, time, period, status and exclusion counts. Separate temporary filename references support cleanup. History does not store the PDF contents or recipients. Android's handoff confirms that a system action was started. External cancellation or delivery may be invisible. The app records cancellation when the OS reports it.
- TBD-04 gives no final retention interval. The chosen default is 24 hours. Unshared drafts are discarded when closed. Copies in use by another app can stay until expiry. Access checks enforce the cutoff in the app. Cache cleanup runs on launch, return to foreground and every 15 minutes while active. An app that is closed cannot run its cleanup timer. Logout clears temporary reports. Profile deletion removes the profile's history and tracked temporary files. PDFs in the app cache are separate from the encrypted history store. Parent-saved copies and files held by recipients remain outside this cleanup.
- No new M-10 SQL is required. Existing M-08 and M-09 migrations and the updated [reports API](../backend/src/routes/reportRoutes.js) are prerequisites for the full online flow. Install updated native apps for the PDF bridge. A Metro reload alone cannot install it.

## Release checks still needed

1. With a non-sensitive profile, compare an online and offline 30-day report against the database, including more than 200 sessions, a duplicate sync page, pending practice, a missing score, a play-only period and a long gap. Measure tap-to-preview time against the proposed five-second target.
2. Check English and Urdu PDFs with long names, several pages, zoom, mirrored headings, repeated table headings and A4 printing. Open a saved PDF on a second device.
3. Check no practice, low storage, interrupted writes, expired files, absent WhatsApp or mail apps, cancelled pickers, no printer and a retry. Check the history after the PIN locks on leaving the app.
4. Switch profiles, revoke consent, delete a profile and log out. Confirm that another child cannot receive the previous preview. Verify temporary cleanup and that a separately saved copy survives.
