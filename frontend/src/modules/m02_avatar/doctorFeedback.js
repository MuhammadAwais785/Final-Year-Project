// Parent preview, visible text, speech and replay all use the same sentence.
const LINES = {
  en: {
    correct: (name) => name ? `Great job, ${name}!` : 'Great job!',
    retry: (name) => name ? `${name}, let's try again!` : "Nice try! Let's try again.",
  },
  ur: {
    correct: (name) => name ? `شاباش، ${name}!` : 'شاباش!',
    retry: (name) => name ? `${name}، آئیں دوبارہ کوشش کریں۔` : 'اچھی کوشش! پھر سے بولیں۔',
  },
};

export function doctorFeedback(kind, language, childName) {
  const name = childName?.trim();
  return { message: LINES[language][kind](name), personalized: !!name };
}
