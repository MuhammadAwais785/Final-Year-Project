import { GAME_TEXT } from './gameText';

// Sound imitation wording on top of the shared game messages (UC-13).
export const SOUND_TEXT = {
  en: {
    ...GAME_TEXT.en,
    choose: 'Which sounds shall we copy?',
    speech: 'Sounds and words',
    nature: 'Animals and nature',
    tryMode: (name) => `Tap Done, then open Copy the sound and choose “${name}”.`,
    slow: 'Play slowly',
    focus: (word) => `Practise “${word}”`,
    wordsTitle: 'Sounds you practised',
    improved: 'You got it after trying again!',
    back: 'My games',
    ask: 'Say it like me!',
    somethingElse: 'Almost!', // a sound that is not right yet is close, not another thing
    next: 'Next sound',
    summary: (c, n) => `You said ${c} of ${n} sounds!`,
    tried: (n) => `You tried ${n} sounds!`,
  },
  ur: {
    ...GAME_TEXT.ur,
    choose: 'آئیں، کس کی آواز نکالیں؟',
    speech: 'آوازیں اور الفاظ',
    nature: 'جانور اور قدرتی آوازیں',
    tryMode: (name) => `ختم دبائیں، پھر آوازوں کا کھیل کھول کر ”${name}“ چنیں۔`,
    slow: 'آہستہ سنیں',
    focus: (word) => `“${word}” کی مشق کریں`,
    wordsTitle: 'آپ نے یہ آوازیں نکالیں',
    improved: 'دوبارہ کوشش کی اور بول لیا!',
    back: 'میرے کھیل',
    ask: 'میری طرح بولیں!',
    somethingElse: 'بس تھوڑا سا اور!',
    next: 'اگلی آواز',
    summary: (c, n) => `آپ نے ${n} میں سے ${c} آوازیں بولیں!`,
    tried: (n) => `آپ نے ${n} آوازیں بولنے کی کوشش کی!`,
  },
};
