// FR-4. Read the phone's local time at the start of the session.
const SALUTATIONS = {
  morning: { en: 'Good morning', ur: 'صبح بخیر' },
  afternoon: { en: 'Good afternoon', ur: 'دوپہر بخیر' },
  evening: { en: 'Good evening', ur: 'شام بخیر' },
};

export const GREETING_PERIODS = Object.keys(SALUTATIONS);

export function greetingPeriod(timestamp) {
  const hour = new Date(timestamp).getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  return 'evening';
}

// Use the same sentence for the bubble, speech, replay and the parent preview.
export function doctorGreeting(period, language, childName) {
  const name = childName?.trim();
  const greeting = SALUTATIONS[period];
  if (language === 'ur') return `${greeting.ur}${name ? '، ' + name : ''}! آئیں کھیلیں!`;
  return `${greeting.en}${name ? ', ' + name : ''}! Let's play!`;
}
