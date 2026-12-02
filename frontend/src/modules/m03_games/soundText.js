import { GAME_TEXT } from './gameText';

// Sound imitation wording on top of the shared game messages (UC-13).
export const SOUND_TEXT = {
  en: {
    ...GAME_TEXT.en,
    ask: 'Say it like me!',
    next: 'Next sound',
    summary: (c, n) => `You said ${c} of ${n} sounds!`,
    tried: (n) => `You tried ${n} sounds!`,
  },
  ur: {
    ...GAME_TEXT.ur,
    ask: 'میری طرح بولیں!',
    next: 'اگلی آواز',
    summary: (c, n) => `آپ نے ${n} میں سے ${c} آوازیں بولیں!`,
    tried: (n) => `آپ نے ${n} آوازیں بولنے کی کوشش کی!`,
  },
};
