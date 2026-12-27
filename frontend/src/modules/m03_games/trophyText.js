import { ACTIVITIES } from '../../../../backend/src/shared/practiceCatalog';
import { BALLOON, DAILY_STARS, STICKERS, TOUCH } from '../../../../backend/src/shared/trophyPolicy';

const names = {
  rabbit: ['Bunny', 'خرگوش'], turtle: ['Turtle', 'کچھوا'], elephant: ['Elephant', 'ہاتھی'],
  butterfly: ['Butterfly', 'تتلی'], kite: ['Kite', 'پتنگ'], umbrella: ['Umbrella', 'چھتری'],
  duck: ['Duck', 'بطخ'], bird: ['Bird', 'چڑیا'], parrot: ['Parrot', 'طوطا'],
  palette: ['Paint box', 'رنگوں کا ڈبہ'], balloon: ['Balloon', 'غبارہ'],
};

export const stickerName = (id, language) => names[id]?.[language === 'ur' ? 1 : 0] || '';
export const collections = Object.entries(STICKERS).flatMap(([game, icons]) =>
  icons.map((id, index) => ({ id, game, level: icons.length > 1 ? index + 1 : null })));

export function stickerSource({ game, level }, language) {
  const t = TROPHY_TEXT[language];
  return [t.game[game], level && t.level(level)].filter(Boolean).join(' · ');
}

export const TROPHY_TEXT = {
  en: {
    title: 'Trophy room', back: 'Go back', collection: 'My stickers', badges: 'My badges',
    gold: (n) => `${n} gold ${n === 1 ? 'star' : 'stars'}`,
    earned: (name) => `${name} sticker and a gold star!`,
    count: (n) => `${n} of ${collections.length} stickers`,
    daily: 'Daily badges', today: (n) => `Today · ${n} / ${DAILY_STARS} answer stars`,
    goal: (n) => n === 1 ? 'First game' : `${n} games`,
    game: { [ACTIVITIES.OBJECT_NAMING]: 'Pictures', [ACTIVITIES.COLOUR_MATCHING]: 'Say a colour',
      [ACTIVITIES.SOUND_IMITATION]: 'Sounds', [TOUCH]: 'Tap a colour', [BALLOON]: 'Blow the balloon' },
    level: (n) => `Level ${n}`, locked: 'Not collected yet',
    intro: 'Finish a game to collect a sticker and a gold star.',
    history: 'Rewards & milestones', latest: 'Recent stickers', events: 'Badge history',
    day: 'Daily star goal', more: 'Show more', less: 'Show less',
    unavailable: 'Your collection could not load. Tap to try again.',
  },
  ur: {
    title: 'میری ٹرافیاں', back: 'واپس جائیں', collection: 'میرے اسٹیکر', badges: 'میرے بیج',
    gold: (n) => n === 1 ? '1 سنہرا ستارہ' : `${n} سنہرے ستارے`,
    earned: (name) => `${name} کا اسٹیکر اور ایک سنہرا ستارہ!`,
    count: (n) => `${collections.length} میں سے ${n} اسٹیکر`,
    daily: 'روزانہ کے بیج', today: (n) => `آج کے جوابات پر ${DAILY_STARS} میں سے ${n} ستارے`,
    goal: (n) => n === 1 ? 'پہلا کھیل' : `${n} کھیل`,
    game: { [ACTIVITIES.OBJECT_NAMING]: 'تصویریں', [ACTIVITIES.COLOUR_MATCHING]: 'رنگ بولیں',
      [ACTIVITIES.SOUND_IMITATION]: 'آوازیں', [TOUCH]: 'رنگ چنیں', [BALLOON]: 'غبارہ پھلائیں' },
    level: (n) => `لیول ${n}`, locked: 'ابھی باقی ہے',
    intro: 'کھیل مکمل کریں اور اسٹیکر کے ساتھ سنہرا ستارہ پائیں۔',
    history: 'انعامات اور کامیابیاں', latest: 'حالیہ اسٹیکر', events: 'حاصل کیے گئے بیج',
    day: 'روزانہ کے ستاروں کا ہدف', more: 'مزید دیکھیں', less: 'کم دکھائیں',
    unavailable: 'انعامات نہیں کھل سکے۔ دوبارہ کوشش کے لیے دبائیں۔',
  },
};
