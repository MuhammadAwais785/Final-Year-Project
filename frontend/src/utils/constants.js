import { BALLOON, BALLOON_COUNT, DAILY_STARS } from '../../../backend/src/shared/trophyPolicy';
import { ROUND_SIZE } from '../../../backend/src/shared/practiceCatalog';
import { MAX_PROMPT_ATTEMPTS } from '../../../backend/src/shared/speechScoring';
import { PACES } from '../../../backend/src/shared/difficultyPolicy';
export { LANGUAGES, CHILD_AGE, CHILD_NAME_MAX_LENGTH, PROFILE_LIMIT } from '../../../backend/src/shared/childProfilePolicy';
// Parent PIN (UC-23, BR-34): 4 digits; 5 wrong tries in a row lock it for 5 minutes (lock time: to confirm with supervisor).
// HASH_ITERATIONS is low on purpose: pure-JS PBKDF2 costs ~0.55 ms per iteration on a mid-range phone (10000 took ~5.5 s). With only 10,000 possible PINs the real
// protection is the lockout (pinLock) and the account PIN; the local hash just keeps the PIN out of plain storage (BR-34). LEGACY_ITERATIONS is for records saved before.
export const PIN = { LENGTH: 4, MAX_ATTEMPTS: 5, LOCK_MS: 5 * 60 * 1000, HASH_ITERATIONS: 500, LEGACY_ITERATIONS: 10000 };
export const MODULES = ['m01_onboarding', 'm02_avatar', 'm03_games', 'm04_speech_ai', 'm05_vision_ai', 'm06_difficulty', 'm07_intervention', 'm08_sync', 'm09_dashboard', 'm10_reports'];
// One id per game and numeric levels, shared by games (M-03), difficulty (M-06) and the break (M-07). Import these; never type the strings.
export { ACTIVITIES, LEVELS } from '../../../backend/src/shared/practiceCatalog';
// Speech game round (UC-5): ROUND_SIZE prompts per round (UC-5 assumption 1: 2-5 minutes; size to confirm with supervisor), hints after 2 fails in a row and up to 3 levels (BR-13),
// move on after 5 tries (UC-5 E2), stars 2 / 1 with a hint (BR-11, BR-13), listen 6s (FR-11), short easy round of 3 after a calming break (BR-28).
// DAILY_MILESTONE_STARS: still to be confirmed with the supervisor (FR-8).
export const GAME = { ROUND_SIZE, HINT_AFTER_FAILS: 2, MAX_HINT_LEVEL: 3, MAX_ATTEMPTS: MAX_PROMPT_ATTEMPTS, STARS_CORRECT: 2, STARS_WITH_HINT: 1, LISTEN_MS: PACES.normal.listenMs, EASY_ROUND_SIZE: 3, DAILY_MILESTONE_STARS: DAILY_STARS };
// Daily play limit (screen time): after DAILY_MINUTES of speech games the Doctor asks for a rest; a grown-up can hold a button to add EXTRA_MINUTES.
// DAILY_MINUTES equals GOALS.MINUTES_MAX, so a parent's daily goal can always be reached. All values are our own: to confirm with supervisor.
export const PLAY_LIMIT = { DAILY_MINUTES: 30, EXTRA_MINUTES: 10, MAX_ROUND_MINUTES: 10 };
// Saved game sessions kept on the phone per child (UC-5 POST-1). Past this, the oldest synced sessions are dropped; unsynced ones are always kept. 200 is our own guess.
export const SESSIONS = { MAX_PER_CHILD: 200 };
export { SPEECH, IMITATION } from '../modules/m04_speech_ai/speechPolicy';
// Microphone levels for the on-device recogniser (M04). DEVICE TUNING: measured on one phone
// (speech whole-clip RMS 0.015-0.025, silence 0.001); re-check on the demo phone.
export const SPEECH_AUDIO = { VOICED_RMS: 0.015, MIN_PEAK_RMS: 0.03, MIN_VOICED_MS: 120,
  // JOB_WAIT_MS: longest wait for a cancelled model job to finish before the next one starts.
  ENERGY_GOOD_RMS: 0.05, JOB_WAIT_MS: 4000,
  // Recovery limits for unresponsive native calls, independent of the child's listening window.
  SETUP_TIMEOUT_MS: 15000, MIC_GRACE_MS: 4000, TRANSCRIBE_TIMEOUT_MS: 12000,
  START_FRAMES: 3, MIN_SPEECH_MS: 300, END_SILENCE_MS: 800, TRIM_PAD_MS: 250, MIN_TRIM_MS: 1000 };
// Blow-the-balloon game (breath control, microphone loudness only). DEVICE TUNING: THRESHOLD_RMS is the chunk RMS (0-1)
// that counts as a blow; check on the demo phone. FILL_MS of steady blowing fills a balloon; it shrinks SHRINK_RATE times as
// fast when the child pauses. POP_MS is how long the pop shows. STARS per balloon, ROUND_BALLOONS per round.
export const BLOW = { ACTIVITY: BALLOON, THRESHOLD_RMS: 0.06, FILL_MS: 2500, SHRINK_RATE: 0.3, POP_MS: 1200, STARS: 2, ROUND_BALLOONS: BALLOON_COUNT };
// Keep some room for reviewing missed words within a new round.
export const DIFFICULTY = { REVIEW_WORDS: 2 };
// Break trigger (M07, BR-27, TBD-04). WINDOW_MS: sustained-stress window. STRESS_THRESHOLD: 0–1.
// MIN_SAMPLES: minimum indicator snapshots in the window before we can trigger.
// MIN_SPAN_RATIO: the samples must cover this share of the window (sustained, not a spike).
export const BREAK = { WINDOW_MS: 10000, STRESS_THRESHOLD: 0.65, MIN_SAMPLES: 3, MIN_SPAN_RATIO: 0.8 };
// Shared with the API so a target can be reached with the available vocabulary.
export { limits as GOALS } from '../../../backend/src/shared/goalPolicy';
// Doctor voice (FR-5, SI-3): text-to-speech settings. RATE, PITCH and SOFT_VOLUME are first guesses: tune on a real device.
// TIMEOUT_MS is a safety net so a missing "finished" event can never block a game; SOFT_VOLUME is for the calm breathing cues (BR-30).
// Per-language Doctor voice (FR-5). Urdu: no pitch shift and a natural rate, because the device engine's Urdu voice distorts when pitched.
export const VOICE = { SLOW_RATE: 0.75, BY_LANGUAGE: { en: { RATE: 0.8, PITCH: 1.1 }, ur: { RATE: 0.9, PITCH: 1.0 } }, TIMEOUT_MS: 10000, SOFT_VOLUME: 0.6 };
// Doctor customisation (UC-6, BR-9): cosmetic only. Name is 2-20 letters (English or Urdu) and spaces, no rude words; the background is one of the
// theme tones behind the Doctor on child screens. The first background (none, no box behind him) is the default. Limits are our own choice: to confirm with supervisor.
export { AVATAR, DEFAULT_APPEARANCE } from '../../../backend/src/shared/avatarPolicy';
