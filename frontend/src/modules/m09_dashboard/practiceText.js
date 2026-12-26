import { URDU_MONTHS } from '../m01_onboarding/baselineText';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const PRACTICE_TEXT = {
  en: {
    practice: 'Daily practice',
    sessions: 'Sessions',
    minutes: 'Minutes',
    correct: 'Correct',
    accuracy: 'Answer accuracy',
    other: 'Inconclusive',
    answers: (n) => n === 1 ? '1 answer' : `${n} answers`,
    gameBreakdown: 'Accuracy by game',
    noAnswers: 'No answers recorded for this period.',
    noPractice: 'No practice recorded for these dates.',
    previous: 'Previous day',
    next: 'Next day',
    explore: 'Tap a day or adjust to explore the chart.',
    notPlayed: 'No answers',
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
    correct: 'درست',
    accuracy: 'درست جوابات کی شرح',
    other: 'غیر حتمی',
    answers: (n) => `${n} جوابات`,
    gameBreakdown: 'ہر کھیل میں درست جواب',
    noAnswers: 'اس مدت میں کوئی جواب درج نہیں ہوا۔',
    noPractice: 'ان دنوں میں مشق درج نہیں ہوئی۔',
    previous: 'پچھلا دن',
    next: 'اگلا دن',
    explore: 'تفصیل کے لیے چارٹ پر کسی دن کو چھوئیں یا دن تبدیل کریں۔',
    notPlayed: 'کوئی جواب نہیں',
    sessionCount: (n) => `${n} سیشن`,
    duration: (m, s) => m === 0 && s ? `${s} سیکنڈ` : s ? `${m} منٹ ${s} سیکنڈ` : `${m} منٹ`,
    correctCount: (n) => `${n} درست جواب`,
    active: (n) => `${n} دن مشق ہوئی`,
    chartLabel: (metric, point) => `روزانہ ${metric}۔ ${point}`,
  },
};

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
    : metric === 'sessions' ? t.sessionCount(point.sessions) : t.correctCount(point.correct);
  return `${shortDate(point.day, language)} · ${value}`;
}
