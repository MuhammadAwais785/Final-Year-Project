// Doctor lines on the child home screen (FR-5). Kept apart so the voice clip generator can read them without the screen.

// Said instead of the greeting when today's play time is used up (PLAY_LIMIT).
export const REST = {
  en: 'Great playing today! Now it is time to rest.',
  ur: 'آج آپ بہت اچھا کھیلے! اب آرام کا وقت ہے۔',
};

export const GREETING = {
  en: (name) => (name ? `Hello ${name}! Let's play!` : "Hello! Let's play!"),
  ur: (name) => (name ? `ہیلو ${name}! آئیں کھیلیں!` : 'ہیلو! آئیں کھیلیں!'),
};
