// Doctor greeting on the child home screen (FR-5). Kept apart so the voice clip generator can read it without the screen.
export const GREETING = {
  en: (name) => (name ? `Hello ${name}! Let's play!` : "Hello! Let's play!"),
  ur: (name) => (name ? `ہیلو ${name}! آئیں کھیلیں!` : 'ہیلو! آئیں کھیلیں!'),
};
