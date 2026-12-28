# Module 9 · Parent dashboard

28 December 2026. Local source review. The migration, deployment, device checks and test runs are pending.

## Parent flow

Open Parent Portal with a PIN and choose Progress dashboard. The profile selector uses the current account's profiles. Changing the child clears the previous results, filters and open details. The screen reads protected storage first, then asks the existing scheduler for a refresh and listens for successful sync. A successful report refresh, a last successful sync and a last saved activity are labelled separately.

- **Overview** shows the selected child's recent speech practice, current goals, rewards, levels, baseline and breaks. A new family can open baseline screening or start a game in Child Mode.
- **Words** opens on 30 days. Choose 7 days for daily points, 30 or 90 days for weekly points, or all recorded weeks. The oldest bar may cover a shorter period. Tap a bar to see outcomes. One active period shows one point and a message. Day 1 uses the first recorded completed level per speech game. The current level uses the same replay as the game.
- **Activity** includes daily active time, games, comparisons of the last 7 and 30 days with their preceding periods, completed lessons and dated goal badges. Open a lesson for its score, stars and available targets.
- **Mood** needs parental permission and actual expression data. The map shows a share for each of three labels, a timeline, stress breaks and persistent episodes. Tap a session for the game, time, breaks and parent alert history. An alert record does not prove push delivery.

## Rules and scope

Chapter 3 FR-24 through FR-26 and the detailed UC-22, UC-24 through UC-26 and BR-34 through BR-38 describe the work. Some cross-references use higher numbers that do not match the detailed entries. The implementation follows the descriptions. The following are engineering choices for review.

- The foreground portal locks after five minutes without a touch or navigation change. Background locking remains in place. Child Mode is outside this timer. Reopening a locked portal discards unfinished parent forms.
- [Scoring](../backend/src/shared/speechScoring.js) resolves retries per question. [Learning history](../backend/src/shared/learningHistory.js) counts a new word on the first completed round with a machine match of at least 60 and hint level 0 or 1. Parent approval alone and repeated words earn no new vocabulary credit. A spoken word and its picture share a catalog identity across language changes. A different practice category cannot give the same word first credit again. Weekly goal progress and level unlocks retain their own rules.
- Only short sound and syllable prompts contribute to letter accuracy. The letters label the practised sound. A whole word score cannot establish the accuracy of each phoneme. Language is captured at play time. Older unlabelled rounds appear separately.
- Time is grouped by local finish date. Speech uses elapsed time less recorded pauses. Activity adds measured play time up to the last successful touch or balloon turn. Incomplete play with recorded time can contribute minutes. The lesson list requires completion. Historical receipts without timing remain unknown. Speech charts, goals and limits keep their existing scope.
- A milestone is derived from the first qualifying completed round of each scheduled plan. The same frequency, duration and independent practice rules drive the goal bar. Renewals have a new start date. The phone retains replaced plans and Supabase retains schedules previously saved there. A plan created and replaced entirely offline exists only on that phone. Plans discarded before this upgrade cannot be reconstructed.
- Module 8 restores older lessons in pages. The phone retains compact results after full attempts leave the 200-session cache. The first sync after upgrade can take longer. Until it completes, first dates and totals reflect available history. Historical details that were never recorded cannot be inferred.
- [Mood calculations](../backend/src/shared/moodPolicy.js) use only valid labelled samples for the selected child and a known session. Expressions contribute counts to happy, confused or frustrated. Percentages use the combined sample count. A session with no labels contributes nothing. Repeated pages are deduplicated. The game saves numeric summaries with the consent version and session identity. No images, recordings or transcripts are added. A head turn, manual break or missing face never supplies a label.
- The expression model was explicitly postponed. The camera currently supplies head pose. Live mood percentages and automatic stress detection still require an evaluated expression source. The permissions link cannot install that model.

## Release and evidence

1. For an existing database, apply [Module 8](../backend/supabase/module-8-sync.sql) first if missing, then [Module 9](../backend/supabase/module-9-dashboard.sql) in Supabase. A fresh database uses [schema.sql](../backend/supabase/schema.sql). The migration adds nullable measurements and protected goal history. The replacement function archives earlier schedules inside the goal write transaction.
2. Deploy the API before updating mobile clients so sync accepts the new fields.
3. When testing is requested, cover the new [dashboard cases](../frontend/__tests__/dashboardInsights.test.js), dashboard and reports, auto-lock, historical restore, game recovery, sync validation and permissions. Confirm new and existing databases and repeated writes with two accounts.
4. On Android and iOS check narrow layouts, larger text, Urdu, profile switching during a slow read, airplane mode, consent withdrawal, foreground timeout, the first restore beyond 200 rounds and repeated goal renewal. Check the one-line legend with parents. Evaluate real expression readings separately when the model is available.
