import { GAME_TEXT } from './gameText';

// Colour matching wording on top of the shared game messages.
export const COLOUR_TEXT = {
  en: {
    ...GAME_TEXT.en,
    ask: 'What colour is this?',
    next: 'Next colour',
    summary: (c, n) => `You named ${c} of ${n} colours!`,
    tried: (n) => `You tried ${n} colours!`,
  },
  ur: {
    ...GAME_TEXT.ur,
    ask: 'یہ کون سا رنگ ہے؟',
    next: 'اگلا رنگ',
    summary: (c, n) => `آپ نے ${n} میں سے ${c} رنگوں کے نام بتائے!`,
    tried: (n) => `آپ نے ${n} رنگ بولنے کی کوشش کی!`,
  },
};

// This summary describes matching, never a spoken word.
export const MATCH_TEXT = {
  en: {
    ...COLOUR_TEXT.en,
    choose: 'How shall we play?',
    voice: 'Say the colour',
    touch: 'Match by touch',
    quiet: 'Microphone off',
    back: 'My games',
    find: (word) => `Find ${word}.`,
    matched: 'You found it!',
    tryAnother: 'Look again. Try another one!',
    showHint: 'Look for the thick outline.',
    hintLabel: 'Try this one',
    tried: (total) => `You matched all ${total} colours with practice!`,
    summary: (first, total) => `You matched all ${total} colours! You got ${first} on the first try.`,
    saveFailed: 'Matches could not be saved. Ask a grown-up to check storage.',
  },
  ur: {
    ...COLOUR_TEXT.ur,
    choose: 'کیسے کھیلیں؟',
    voice: 'رنگ کا نام بولیں',
    touch: 'رنگ ملا کر دکھائیں',
    quiet: 'مائیک بند رہے گا',
    back: 'میرے کھیل',
    find: (word) => `${word} رنگ ڈھونڈیں۔`,
    matched: 'شاباش، آپ نے ڈھونڈ لیا!',
    tryAnother: 'پھر دیکھیں، کوئی اور رنگ چنیں۔',
    showHint: 'موٹے کنارے والا رنگ دیکھیں۔',
    hintLabel: 'اسے چنیں',
    tried: (total) => `آپ نے مشق کر کے سارے ${total} رنگ ملا لیے!`,
    summary: (first, total) => `آپ نے ${total} رنگ ملائے! ${first} پہلی کوشش میں ملے۔`,
    saveFailed: 'نتیجے محفوظ نہیں ہو سکے۔ کسی بڑے سے فون میں خالی جگہ چیک کروائیں۔',
  },
};
