export const LANGUAGES = { ENGLISH: 'en', URDU: 'ur' };
export const CHILD_AGE = { MIN: 3, MAX: 7 }; // BR-1
export const CHILD_NAME_MAX_LENGTH = 30;
// Parent PIN (UC-23, BR-34): 4 digits; 5 wrong tries in a row lock it for 5 minutes (lock time: to confirm with supervisor).
// HASH_ITERATIONS is low on purpose: pure-JS PBKDF2 costs ~0.55 ms per iteration on a mid-range phone (10000 took ~5.5 s). With only 10,000 possible PINs the real
// protection is the lockout (pinLock) and the account PIN; the local hash just keeps the PIN out of plain storage (BR-34). LEGACY_ITERATIONS is for records saved before.
export const PIN = { LENGTH: 4, MAX_ATTEMPTS: 5, LOCK_MS: 5 * 60 * 1000, HASH_ITERATIONS: 500, LEGACY_ITERATIONS: 10000 };
export const MODULES = ['m01_onboarding', 'm02_avatar', 'm03_games', 'm04_speech_ai', 'm05_vision_ai', 'm06_difficulty', 'm07_intervention', 'm08_sync', 'm09_dashboard', 'm10_reports'];
// One id per game and numeric levels, shared by games (M-03), difficulty (M-06) and the break (M-07). Import these; never type the strings.
export const ACTIVITIES = { OBJECT_NAMING: 'object_naming', COLOUR_MATCHING: 'colour_matching', SOUND_IMITATION: 'sound_imitation' };
export const LEVELS = [1, 2, 3];
// Speech game round (UC-5): ROUND_SIZE prompts per round (UC-5 assumption 1: 2-5 minutes; size to confirm with supervisor), hints after 2 fails in a row and up to 3 levels (BR-13),
// move on after 5 tries (UC-5 E2), stars 2 / 1 with a hint (BR-11, BR-13), listen 6s (FR-11), short easy round of 3 after a calming break (BR-28).
// DAILY_MILESTONE_STARS: still to be confirmed with the supervisor (FR-8).
export const GAME = { ROUND_SIZE: 6, HINT_AFTER_FAILS: 2, MAX_HINT_LEVEL: 3, MAX_ATTEMPTS: 5, STARS_CORRECT: 2, STARS_WITH_HINT: 1, LISTEN_MS: 6000, EASY_ROUND_SIZE: 3, DAILY_MILESTONE_STARS: 10 };
// Daily play limit (screen time): after DAILY_MINUTES of speech games the Doctor asks for a rest; a grown-up can hold a button to add EXTRA_MINUTES.
// DAILY_MINUTES equals GOALS.MINUTES_MAX, so a parent's daily goal can always be reached. All values are our own: to confirm with supervisor.
export const PLAY_LIMIT = { DAILY_MINUTES: 30, EXTRA_MINUTES: 10, MAX_ROUND_MINUTES: 10 };
// Saved game sessions kept on the phone per child (UC-5 POST-1). Past this, the oldest synced sessions are dropped; unsynced ones are always kept. 200 is our own guess.
export const SESSIONS = { MAX_PER_CHILD: 200 };
// Speech recogniser thresholds (M04, TBD-03). Values are starting points; supervisor to confirm.
// CONFIDENCE_MIN: below this → inconclusive (BR-22). SCORE_PASS: below this → incorrect (BR-23).
export const SPEECH = { CONFIDENCE_MIN: 0.6, SCORE_PASS: 60 };
// Microphone levels for the on-device recogniser (M04). DEVICE TUNING: measured on one phone
// (speech whole-clip RMS 0.015-0.025, silence 0.001); re-check on the demo phone.
export const SPEECH_AUDIO = { VOICED_RMS: 0.015, MIN_PEAK_RMS: 0.03, MIN_VOICED_MS: 120, NOISE_VOICED_MS: 300,
  // ENERGY_MIN_MS: voiced length needed before loudness alone can pass a Level 1 sound (BR-16).
  // JOB_WAIT_MS: longest wait for a cancelled model job to finish before the next one starts.
  ENERGY_MIN_RMS: 0.03, ENERGY_GOOD_RMS: 0.05, ENERGY_MIN_MS: 450, JOB_WAIT_MS: 4000,
  START_FRAMES: 3, MIN_SPEECH_MS: 300, END_SILENCE_MS: 800, TRIM_PAD_MS: 250, MIN_TRIM_MS: 1000 };
// Blow-the-balloon game (breath control, microphone loudness only). DEVICE TUNING: THRESHOLD_RMS is the chunk RMS (0-1)
// that counts as a blow; check on the demo phone. FILL_MS of steady blowing fills a balloon; it shrinks SHRINK_RATE times as
// fast when the child pauses. POP_MS is how long the pop shows. STARS per balloon, ROUND_BALLOONS per round.
export const BLOW = { THRESHOLD_RMS: 0.06, FILL_MS: 2500, SHRINK_RATE: 0.3, POP_MS: 1200, STARS: 2, ROUND_BALLOONS: 3 };
// Difficulty / level locking (M06, BR-14). PROMOTE_AFTER_CORRECT: consecutive passed rounds before promoting.
// ROUND_PASS_RATIO: minimum correct/practiced ratio for a completed round to count as passed (to confirm with supervisor).
// DEMOTE_AFTER_FAILED: failed rounds in a row at a level before going one level down (FR-17). REVIEW_WORDS: missed words from earlier rounds
// put back into a new round. Both are our own choice: to confirm with supervisor.
export const DIFFICULTY = { PROMOTE_AFTER_CORRECT: 3, ROUND_PASS_RATIO: 0.7, DEMOTE_AFTER_FAILED: 2, REVIEW_WORDS: 2 };
// Break trigger (M07, BR-27, TBD-04). WINDOW_MS: sustained-stress window. STRESS_THRESHOLD: 0–1.
// MIN_SAMPLES: minimum indicator snapshots in the window before we can trigger.
// MIN_SPAN_RATIO: the samples must cover this share of the window (sustained, not a spike).
// NO_RESPONSE_STREAK / WRONG_STREAK: game-based break triggers when camera is off (proposed SRS CR for FR-19; supervisor to confirm).
export const BREAK = { WINDOW_MS: 10000, STRESS_THRESHOLD: 0.65, MIN_SAMPLES: 3, MIN_SPAN_RATIO: 0.8, NO_RESPONSE_STREAK: 3, WRONG_STREAK: 4 };
// Attention / gaze monitoring (M05, FR-4). LOOKED_AWAY_MS: continuous looking-away / face-missing duration before
// the Doctor recalls attention. MAX_HEAD_ANGLE_DEG: head turn/tilt beyond which the child is looking away.
// SAMPLE_INTERVAL_MS: 250 ms = 4 fps (within the 2-5 fps camera target).
export const ATTENTION = { LOOKED_AWAY_MS: 5000, MAX_HEAD_ANGLE_DEG: 20, SAMPLE_INTERVAL_MS: 250 };
// Goals (FR-3): at most MAX goals per child (BR-7). BR-8 is not described in DESIGN.md or next-tasks.md, so no rule is built on it yet.
// The word and minute ranges are our own guesses: to confirm with supervisor.
export const GOALS = { MAX: 5, WORDS_MIN: 1, WORDS_MAX: 50, MINUTES_MIN: 5, MINUTES_MAX: 30 };
// Doctor voice (FR-5, SI-3): text-to-speech settings. RATE, PITCH and SOFT_VOLUME are first guesses: tune on a real device.
// TIMEOUT_MS is a safety net so a missing "finished" event can never block a game; SOFT_VOLUME is for the calm breathing cues (BR-30).
// Per-language Doctor voice (FR-5). Urdu: no pitch shift and a natural rate, because the device engine's Urdu voice distorts when pitched.
export const VOICE = { BY_LANGUAGE: { en: { RATE: 0.8, PITCH: 1.1 }, ur: { RATE: 0.9, PITCH: 1.0 } }, TIMEOUT_MS: 10000, SOFT_VOLUME: 0.6 };
// Doctor customisation (UC-6, BR-9): cosmetic only. Name is 2-20 letters (English or Urdu) and spaces, no rude words; the background is one of the
// theme tones behind the Doctor on child screens. The first background (none, no box behind him) is the default. Limits are our own choice: to confirm with supervisor.
export const AVATAR = { NAME_MIN: 2, NAME_MAX: 20, BACKGROUNDS: ['none', 'sky', 'peach', 'mint'] };
// Sound Imitation scoring thresholds (M04, BR-16 "stricter matching at phoneme level").
// PHONEME_PASS: easiest level (child repeats a single sound, e.g. "aaa").
// SYLLABLE_PASS: mid level (e.g. "ap" from "apple").
// WORD_PASS: hardest level — same as SPEECH.SCORE_PASS (full word match).
// BR-16: the phoneme level is soft (40) and the word level is strict (60). To confirm with supervisor.
export const IMITATION = { PHONEME_PASS: 40, SYLLABLE_PASS: 50, WORD_PASS: 60 };
