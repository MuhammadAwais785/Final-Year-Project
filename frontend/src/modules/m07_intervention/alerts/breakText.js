import { BLOW } from '../../../utils/constants';
import { DASHBOARD_TEXT } from '../../m09_dashboard/dashboardText';

export const BREAK_TEXT = {
  en: {
    history: 'Break history', more: 'Show more breaks', manual: 'Chosen break', auto: 'Guided break',
    round: (turns, stars) => 'Round totals · Turns ' + turns + ' · Stars ' + stars,
    balloon: 'Blow a balloon', game: 'Play', seconds: 's', early: 'Left early',
    breathing: 'Breathing', media: 'Sounds', completed: 'finished', partial: 'started', skipped: 'skipped',
    unknown: 'No fresh reading', lower: 'Reading eased', high: 'Reading still high',
    persistent: 'High readings continued', seen: 'Dismissed', queued: 'Notification pending',
    sending: 'Sending notification', accepted: 'Push accepted by service', failed: 'Push failed',
    merged: 'Grouped notification', in_app: 'In-app alert only', dismissed: 'Dismissed before sending',
    local: 'Only on this phone', pending: 'Waiting to sync', unconfirmed: 'Push status unavailable',
    note: 'These are activity notes. They cannot tell you how your child feels.',
    check: 'Please check in gently with your child.', count: (n) => n + ' related breaks',
    error: 'Some updates could not be loaded. Saved alerts are still available.',
    saveError: 'Could not dismiss this alert. Please try again.', retry: 'Retry',
  },
  ur: {
    history: 'وقفوں کی تفصیل', more: 'مزید وقفے دیکھیں', manual: 'اپنی مرضی سے وقفہ', auto: 'رہنمائی کے ساتھ وقفہ',
    round: (turns, stars) => 'پورا راؤنڈ · باریاں ' + turns + ' · ستارے ' + stars,
    balloon: 'غبارہ پھلائیں', game: 'کھیل', seconds: ' سیکنڈ', early: 'جلدی ختم کیا',
    breathing: 'سانس کی مشق', media: 'آوازیں', completed: 'مکمل', partial: 'جزوی', skipped: 'چھوڑ دیا',
    unknown: 'نئی ریڈنگ نہیں ملی', lower: 'ریڈنگ کم ہوئی', high: 'آخری ریڈنگ بلند تھی',
    persistent: 'ریڈنگ مسلسل بلند رہی', seen: 'اطلاع بند کر دی', queued: 'اطلاع زیرِ التوا ہے',
    sending: 'اطلاع بھیجی جا رہی ہے', accepted: 'سروس نے اطلاع قبول کر لی', failed: 'اطلاع نہیں بھیجی جا سکی',
    merged: 'مشترکہ اطلاع', in_app: 'صرف ایپ میں اطلاع', dismissed: 'بھیجنے سے پہلے بند کر دی',
    local: 'صرف اس فون پر', pending: 'سنک کا انتظار ہے', unconfirmed: 'اطلاع کی تصدیق نہیں ہوئی',
    note: 'یہ صرف سرگرمی کا ریکارڈ ہے۔ اس سے بچے کے احساسات کا تعین نہیں ہوتا۔',
    check: 'براہ کرم بچے کے پاس جائیں اور نرمی سے اس کا حال پوچھیں۔', count: (n) => n + ' متعلقہ وقفے',
    error: 'کچھ معلومات نہیں مل سکیں۔ محفوظ اطلاعات موجود ہیں۔',
    saveError: 'اطلاع بند نہیں ہو سکی۔ دوبارہ کوشش کریں۔', retry: 'دوبارہ کوشش کریں',
  },
};

export function activityLabel(activity, language) {
  const t = BREAK_TEXT[language];
  return activity === BLOW.ACTIVITY ? t.balloon : DASHBOARD_TEXT[language].activities[activity] || t.game;
}

export function displayTime(time, language) {
  return new Date(time).toLocaleString(language === 'ur' ? 'ur-PK' : 'en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}
