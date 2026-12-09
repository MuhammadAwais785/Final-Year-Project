# Usability check on real devices (Task 16, POR-1)

Goal: run the app on **2 Android phones and 1 iPhone**, go through every main flow, and write down what works, what breaks and what confuses the user.

Fill one copy of the results table per device. Add screenshots to `docs/testing/screenshots/<device>/`.

## Before you start

- [ ] Backend running on the laptop and reachable from the phone (same Wi-Fi; the app's API address set to the laptop's IP for this test build).
- [ ] App installed (Android: APK; iPhone: built from Xcode).
- [ ] Phone volume on, not on silent (the Doctor speaks).
- [ ] If a child takes part: a parent is present and has agreed. Take **no photos or video of the child**; screenshots of the screen only.

## Devices

| Device | Model | OS version | Screen size | Tester | Date |
| --- | --- | --- | --- | --- | --- |
| Android 1 | | | | | |
| Android 2 | | | | | |
| iPhone | | | | | |

## Flows to test

Mark each step **Pass**, **Fail** or **Issue** (works but confusing or looks wrong). Do the full list once in English and once in Urdu.

### A. Parent setup

| # | Step | Check | Result | Notes |
| --- | --- | --- | --- | --- |
| A1 | Create account, then log out and log in again | Errors are clear; wrong password shows a message, not a crash | | |
| A2 | Set the parent PIN, then enter a wrong PIN 5 times | Locks for 5 minutes with a clear message; correct PIN opens the Parent Portal quickly (under 1 s) | | |
| A3 | Add a child (name, age, language) | Only ages 3–7 can be picked; an Urdu name works | | |
| A4 | Consent screen | Every switch is clear; camera is off by default | | |
| A5 | Baseline check | Questions read well; result is saved | | |
| A6 | Goals | Suggested goals appear; can edit; at most 5 | | |
| A7 | Doctor settings (name, background) | Bad words refused; name shows in Child Mode | | |
| A8 | Switch the parent language EN ↔ اردو | Whole screen changes; no mixed languages; no cut-off Urdu words | | |

### B. Child Mode

| # | Step | Check | Result | Notes |
| --- | --- | --- | --- | --- |
| B1 | Open Child Mode | Child's name, stars, Doctor greeting spoken and shown | | |
| B2 | Level pills on each game | Current level coloured, locked levels grey with a lock | | |
| B3 | Back button / swipe back | Does **not** leave Child Mode | | |
| B4 | Hold-to-exit | Short tap does nothing; holding exits | | |

### C. Games (do each: What is this?, Colours, Copy the sound)

| # | Step | Check | Result | Notes |
| --- | --- | --- | --- | --- |
| C1 | Start a round | Doctor asks; "Listening…" appears only after the Doctor stops speaking | | |
| C2 | Microphone permission | Asked once; app still works if refused | | |
| C3 | Hint after two misses | Hint appears and is spoken | | |
| C4 | Finish a round | Summary with stars; stars added to the total | | |
| C5 | Leave in the middle | Round saved as partial; no stars lost | | |
| C6 | Replay button on the speech bubble | Doctor repeats the line | | |

Note: speech recognition is still a stand-in (M-04): it does not use the microphone and marks every answer right after about 1.5 s. Test the flow, not the scoring; check the real microphone again when M-04 arrives.

### D. Calming break

| # | Step | Check | Result | Notes |
| --- | --- | --- | --- | --- |
| D1 | Open the break | Breathing circle moves smoothly; no microphone used | | |
| D2 | Soothing sounds | Sounds play; soft voice | | |
| D3 | After the break | An easy activity starts, not the same game; stars kept | | |

### E. Parent side after playing

| # | Step | Check | Result | Notes |
| --- | --- | --- | --- | --- |
| E1 | Sync | Played rounds appear in the dashboard after reopening the app | | |
| E2 | Dashboard and reports | Numbers match what was played; PDF report opens | | |
| E3 | Turn off Wi-Fi, play a round, turn it back on | Round syncs later; nothing lost | | |

### F. General

| # | Check | Result | Notes |
| --- | --- | --- | --- |
| F1 | Text readable without zooming; buttons easy to tap for a small child | | |
| F2 | Urdu text not cut off anywhere (especially the last word of titles) | | |
| F3 | App does not freeze or crash; note any slow screens | | |
| F4 | Doctor's voice speed and pitch feel right for a young child (EN and UR) | | |
| F5 | Status bar (time, battery) visible on every screen | | |

## Observations

What confused the parent or child, where they hesitated, what they said:

-

## Issues found

| # | Device | Flow step | What happened | Screenshot | Severity (high / medium / low) | Owner |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | | | | | | |
