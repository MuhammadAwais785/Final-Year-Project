import { DASHBOARD_TEXT } from '../m09_dashboard/dashboardText';
import { GOALS_TEXT } from '../m01_onboarding/goalsText';
import { PORTAL_TEXT } from '../m01_onboarding/portalText';
import { LEVEL_TEXT } from '../m03_games/levelBadgesText';
import { RECENT_ROUNDS } from '../../../../backend/src/shared/difficultyPolicy';

const copy = {
  en: {
    intro: 'Automatic practice follows progress in each game. A fixed level is for practice on this phone and keeps earned levels safe.',
    next: 'Suggested next game', change: 'Choose practice level',
    automatic: 'Automatic', locked: 'Locked', active: 'Automatic level',
    note: 'Unlock a higher level by practising without help. Fixed rounds still earn stars.',
    accuracy: 'Independent accuracy', response: 'Time to start speaking', hints: 'Prompts with hints',
    pace: 'Doctor’s pace', normal: 'Normal', gentle: 'Gentle', slow: 'Slow',
    seconds: (ms) => (ms / 1000).toFixed(1) + ' sec',
    evidence: 'Up to ' + RECENT_ROUNDS + ' recent full rounds per game. Only clear, scored first answers count toward accuracy. The timer starts when the microphone opens.',
    areas: 'Practice areas', strength: 'Going well', revisit: 'Practise together', unknown: 'More practice needed',
    source: 'These estimates use recent answers and available screening results. A dash means there is not enough information.',
    words: 'Try these again', goals: 'Review learning goals', pending: 'No complete speech rounds yet.',
    save: 'Save practice levels', saving: 'Saving…', saved: 'Practice levels saved on this phone.',
    pin: 'Enter your parent PIN to confirm the practice levels.',
    failed: 'Could not save levels. Check phone storage and try again.',
    readFailed: 'Could not load learning history. Check phone storage and try again.',
    log: 'Round history', more: 'Show earlier rounds', tries: 'Attempts',
    reasons: {
      unlocked: 'New level unlocked', easier: 'Two rounds needed extra support', return: 'Ready for a higher level again',
      review: 'Review this skill together', practice: 'Keep practising at this level', mastered: 'Top level mastered',
      insufficient: 'Too few scored answers to adjust', manual: 'Fixed practice. Automatic level unchanged.',
      otherLevel: 'Practice outside the current level',
    },
  },
  ur: {
    intro: 'خودکار مشق میں ہر کھیل کا لیول کارکردگی کے مطابق بدلتا ہے۔ اس فون پر لیول مقرر کرنے سے پہلے سے کھلے لیول محفوظ رہیں گے۔',
    next: 'اگلے کھیل کی تجویز', change: 'مشق کا لیول چنیں',
    automatic: 'خودکار', locked: 'بند', active: 'خودکار لیول',
    note: 'اگلا لیول کھولنے کے لیے بغیر مدد کے مشق کریں۔ مقررہ مشق میں بھی ستارے ملتے ہیں۔',
    accuracy: 'بغیر مدد کے درست جواب', response: 'بولنا شروع کرنے کا وقت', hints: 'اشارے والے سوال',
    pace: 'ڈاکٹر کی رفتار', normal: 'معمول', gentle: 'قدرے آہستہ', slow: 'آہستہ',
    seconds: (ms) => (ms / 1000).toFixed(1) + ' سیکنڈ',
    evidence: 'ہر کھیل کے آخری ' + RECENT_ROUNDS + ' مکمل راؤنڈ تک کا خلاصہ۔ درستگی کے لیے صرف قابلِ جانچ پہلے جواب گنے جاتے ہیں۔ وقت مائیک کھلنے سے شروع ہوتا ہے۔',
    areas: 'مشق کے موضوعات', strength: 'اچھی پیش رفت', revisit: 'مل کر مشق کریں', unknown: 'مزید مشق درکار ہے',
    source: 'یہ اندازے حالیہ جوابات اور دستیاب ابتدائی جائزے کی بنیاد پر ہیں۔ لکیر کا مطلب ہے کہ معلومات ناکافی ہیں۔',
    words: 'دوبارہ مشق کریں', goals: 'سیکھنے کے اہداف دیکھیں', pending: 'ابھی بولنے کی مشق کا کوئی راؤنڈ مکمل نہیں ہوا۔',
    save: 'مشق کے لیول محفوظ کریں', saving: 'محفوظ ہو رہا ہے…', saved: 'مشق کے لیول اس فون پر محفوظ ہو گئے۔',
    pin: 'مشق کے لیول کی تصدیق کے لیے والدین کا پن درج کریں۔',
    failed: 'لیول محفوظ نہیں ہوئے۔ فون میں جگہ دیکھ کر دوبارہ کوشش کریں۔',
    readFailed: 'مشق کا ریکارڈ نہیں کھل سکا۔ فون میں جگہ دیکھ کر دوبارہ کوشش کریں۔',
    log: 'راؤنڈ کی تفصیل', more: 'پچھلے راؤنڈ دکھائیں', tries: 'کوششیں',
    reasons: {
      unlocked: 'نیا لیول کھل گیا', easier: 'دو راؤنڈ میں اضافی مدد درکار تھی', return: 'اگلے لیول کے لیے دوبارہ تیار',
      review: 'اس موضوع کی مل کر مشق کریں', practice: 'اسی لیول پر مشق جاری رکھیں', mastered: 'آخری لیول مکمل',
      insufficient: 'لیول بدلنے کے لیے قابلِ جانچ جوابات کم ہیں', manual: 'مقررہ مشق۔ خودکار لیول نہیں بدلا۔',
      otherLevel: 'موجودہ لیول کے علاوہ مشق',
    },
  },
};

export function difficultyText(language) {
  return { ...copy[language], language, title: PORTAL_TEXT[language].difficulty,
    games: DASHBOARD_TEXT[language].activities, skills: GOALS_TEXT[language].skills, level: LEVEL_TEXT[language].level };
}
