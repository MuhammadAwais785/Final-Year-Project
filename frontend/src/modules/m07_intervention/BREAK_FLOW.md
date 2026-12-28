# Calming breaks in Child Mode

## Parent sound preference

In **Parent Portal**, select a child and open **Child settings → Calming sounds**. Tap **Listen** to hear up to eight seconds of Rain, Birds or Ocean waves at the same soft volume used in a break. **Stop** ends the preview early. Starting another preview, leaving the screen or sending the app to the background also stops playback. Previewing a sound creates no break event.

Tap a sound name to select it, then tap **Save sound**. The **Current sound** label marks the saved choice until the save succeeds. The save button stays disabled while the current sound is selected. Going back without saving discards the draft. If saving fails, the parent can retry with the same selection.

The app stores only the sound ID under the chosen child's profile on this phone. Profile deletion removes it. Manual and automatic breaks use this preference. A missing or invalid choice defaults to Rain. If storage cannot be read, the parent can retry and the child can still take a break with Rain. Changing or muting the sound during a break lasts only for that break.

## Manual break

Open a game, tap **Pause game** and choose **Take a breathing break**. This works in speech practice, colour touch and Blow the balloon. The microphone and game camera stop. The saved sound starts softly and the Doctor guides three cycles of four seconds in and four seconds out.

- Tap the sound name to choose Rain, Birds or Ocean waves. Tap a bubble to gently shrink or grow it. The phone's reduced motion setting disables continuous movement.
- Mute affects nature sounds. The Doctor still gives short spoken cues and the words stay visible. If a clip cannot play, the app tries a quiet local tone. If the audio engine fails, the visual exercise remains available.
- Tap **I feel better** during manual breathing to return to the pause menu. After three cycles the child can listen, repeat or continue to the Doctor's closing message. **Continue playing** resumes the original round. Holding the exit button leaves the game.
- The break has no score or speech task. The app cannot tell whether the child breathed as shown.

## Automatic break

FR-19, FR-20, UC-17 and BR-27 to BR-30 apply to the three monitored game routes. The balloon exercise currently offers manual breaks only.

1. M-05 needs parent camera permission and a separate, valid expression signal. The current camera returns head direction only. A head turn, missing face, wrong answer or silence cannot start this automatic flow.
2. M-05 resets its signal window on poor quality or gaps. M-07 checks at least three distinct samples spanning eight seconds in the last ten, all at or above 0.65. These are provisional settings.
3. The game changes to paused before any history read. A late recognition result or colour tap cannot score. The mounted game retains prompt order, attempts, feedback position, hint level and rewards. If an answer was already credited, the next unanswered prompt is used. Normal exit still saves eligible partial progress once. A killed app cannot restore this in-memory checkpoint.
4. The saved sound begins with the welcome. After 4.5 seconds the Doctor starts breathing guidance unless the child has already chosen an activity. Background time does not advance the cues. Returning to the app restarts the current breathing phase.
5. The break opens its own recovery window with permission. It accepts only new, time-matched expression samples. Gaps, poor quality or backgrounding clear the current readings. Turning the camera off is immediate and stays in effect for the easy activity.
6. A second sustained high window during the break ends the session with a thank-you screen and records a parent check-in. A high final reading by itself ends the session gently without a check-in. If the reading drops, or there is no reliable reading and the child chooses to continue, the next activity is easy. Missing evidence stays labelled unknown.
7. BR-28 calls for an easy first activity and UC-17 allows the interrupted round to continue. The app opens three level-one prompts from the easiest available alternative first. **Done** returns to the original pause menu. The earned stars update the displayed balance without a second credit. The original speech session excludes both the break and the short round from practice time.
8. A further break during the easy round leads to Child Home or a thank-you screen. The app never stacks another recovery game.

## Records and limits

The local per-child record stores the activity, trigger, timestamps, exit status and separate breathing and media outcomes. Completing a breathing sequence means the cues finished. Ten seconds of foreground audio across choices counts as completed media. This is a provisional reporting threshold. Earlier exits are always allowed.

Manual breaks stay on this phone. The parent's sound preference also stays local. An automatic event can include the last sound played, breathing and media results, a session reference, recovery category and aggregate scores when sharing is allowed at capture, save and upload. No image, sound recording, transcript or sequence of readings is sent.

## Parent check-ins

Open **Parent Portal → Parent notifications** to connect this phone. A push uses a generic reminder with no name or readings. Tapping it requires the Parent PIN. The app looks up the event in the signed-in parent's records and opens the matching child's Dashboard. If it cannot resolve the event, the portal remains available. A pending alert is visible there even when no push service is connected.

**View Progress** highlights the selected break and shows round totals if a corresponding session has been saved. **Dismiss** marks only the displayed group as seen. The history stays available. Repeated alerts for the same child within five minutes share a card. Acknowledging a saved cloud record queues only the identifiers and the dismissal. A local-only event stays local.

See [deployment and verification](../../../../docs/module-7-intervention.md). The expression model and real-device evidence are still pending. The current camera cannot trigger these automatic checks.
