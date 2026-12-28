import { URDU_MONTHS } from '../m01_onboarding/baselineText';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const PRACTICE_TEXT = {
  en: {
    practice: 'Daily practice',
    sessions: 'Sessions',
    minutes: 'Minutes',
    matched: 'Correct',
    independent: (n) => `${n} correct without help.`,
    accuracy: 'Answer accuracy',
    other: 'Still practising',
    close: (n) => n === 1 ? '1 scored answer was close.' : `${n} scored answers were close.`,
    answers: (n) => n === 1 ? '1 scored question' : `${n} scored questions`,
    excluded: (n) => n === 1 ? '1 question counted as practice only.' : `${n} questions counted as practice only.`,
    gameBreakdown: 'Accuracy by game',
    noAnswers: 'No scored answers for this period.',
    noPractice: 'No practice recorded for these dates.',
    previous: 'Previous day',
    next: 'Next day',
    explore: 'Tap a day or adjust to explore the chart.',
    notPlayed: 'No scored answers',
    sessionCount: (n) => n === 1 ? '1 session' : `${n} sessions`,
    duration: (m, s) => m === 0 && s ? `${s} sec` : s ? `${m} min ${s} sec` : `${m} min`,
    correctCount: (n) => `${n} correct`,
    active: (n) => n === 1 ? '1 active day' : `${n} active days`,
    chartLabel: (metric, point) => `${metric} by day. ${point}`,
  },
  ur: {
    practice: 'روزانہ مشق',
    sessions: 'سیشن',
    minutes: 'منٹ',
    matched: 'درست',
    independent: (n) => `${n} جواب بغیر مدد کے درست تھے۔`,
    accuracy: 'درست جوابات کی شرح',
    other: 'مزید مشق',
    close: (n) => `${n} جواب درست جواب کے قریب تھے۔`,
    answers: (n) => `${n} سوالوں کے جواب جانچے گئے`,
    excluded: (n) => `${n} سوال صرف مشق میں شمار ہوئے۔`,
    gameBreakdown: 'ہر کھیل میں درست جواب',
    noAnswers: 'اس مدت میں کوئی جواب جانچا نہیں گیا۔',
    noPractice: 'ان دنوں میں مشق درج نہیں ہوئی۔',
    previous: 'پچھلا دن',
    next: 'اگلا دن',
    explore: 'تفصیل کے لیے چارٹ پر کسی دن کو چھوئیں یا دن تبدیل کریں۔',
    notPlayed: 'کوئی جواب جانچا نہیں گیا',
    sessionCount: (n) => `${n} سیشن`,
    duration: (m, s) => m === 0 && s ? `${s} سیکنڈ` : s ? `${m} منٹ ${s} سیکنڈ` : `${m} منٹ`,
    correctCount: (n) => `${n} درست جواب`,
    active: (n) => `${n} دن مشق ہوئی`,
    chartLabel: (metric, point) => `روزانہ ${metric}۔ ${point}`,
  },
};

export function shortTime(at) {
  const date = new Date(at);
  return [date.getHours(), date.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':');
}

export function shortDate(day, language) {
  const date = new Date(day);
  const months = language === 'ur' ? URDU_MONTHS : MONTHS;
  return `${date.getDate()} ${months[date.getMonth()]}`;
}

export function tickLabel(day, weekday) {
  const date = new Date(day);
  return weekday ? DAYS[date.getDay()] : String(date.getDate());
}

export function pointLabel(point, metric, language) {
  const t = PRACTICE_TEXT[language];
  const seconds = Math.round(point.duration / 1000);
  const value = metric === 'minutes' ? t.duration(Math.floor(seconds / 60), seconds % 60)
    : metric === 'sessions' ? t.sessionCount(point.sessions) : t.correctCount(point.matched);
  return `${shortDate(point.day, language)} · ${value}`;
}
