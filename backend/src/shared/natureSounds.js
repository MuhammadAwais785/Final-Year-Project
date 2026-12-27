// UC-13. The effect illustrates the source. The child copies the spoken
// model, not the length, pitch, or number of calls in the recording.
const sources = [
  {
    icon: 'cat',
    en: { calls: ['meow', 'miaow', 'mew'], subject: 'cat', clue: 'A kitten is calling. Start with your lips together.' },
    ur: { calls: ['میاؤں', 'میائوں', 'میاؤ'], subject: 'بلی', roman: ['meow', 'miao', 'miyau'],
      romanSubject: 'billi', clue: 'بلی کی طرح پہلے ہونٹ ملائیں، پھر منہ کھولیں۔' },
  },
  {
    icon: 'dog',
    en: { calls: ['woof', 'wuff'], subject: 'dog', clue: 'Round your lips like a little puppy.' },
    ur: { calls: ['بھوں', 'بھوؤں'], subject: 'کتا', roman: ['bhon', 'bhow', 'bhau'],
      romanSubject: 'kutta', clue: 'کتے کی آواز کے لیے ہونٹ ملائیں، پھر گول کریں۔' },
  },
  {
    icon: 'duck',
    en: { calls: ['quack', 'kwak'], subject: 'duck', clue: 'Open and close your mouth like a duck’s bill.' },
    ur: { calls: ['قیں', 'کیں'], subject: 'بطخ', roman: ['qain', 'kain', 'quack'],
      romanSubject: 'batakh', clue: 'بطخ کی چونچ کی طرح منہ کھولیں اور بند کریں۔' },
  },
  {
    icon: 'bird',
    en: { calls: ['tweet', 'tweeet'], subject: 'bird', clue: 'Make a short, bright sound like a little bird.' },
    ur: { calls: ['چوں', 'چو'], subject: 'چڑیا', roman: ['choon', 'chun', 'choo'],
      romanSubject: 'chirya', clue: 'چڑیا کی طرح ایک چھوٹی سی آواز نکالیں۔' },
  },
  {
    icon: 'rain',
    en: { calls: ['drip'], subject: 'rain', clue: 'Imagine a little drop falling off a leaf.' },
    ur: { calls: ['ٹپ'], subject: 'بارش', roman: ['tip', 'tap'],
      romanSubject: 'barish', clue: 'سوچیں پتے سے بارش کا قطرہ گرتا ہے۔' },
  },
  {
    icon: 'waves',
    en: { calls: ['splash'], subject: 'waves', clue: 'Imagine a wave landing on the sand.' },
    ur: { calls: ['چھپاک', 'چھپاق'], subject: 'لہریں', roman: ['chhapak', 'chapak'],
      romanSubject: 'lehrain', clue: 'سوچیں لہر کنارے سے ٹکرائی ہے۔' },
  },
];

function model(source, level, language) {
  const { subject, calls, roman, romanSubject, clue } = source;
  const urdu = language === 'ur';
  const phrases = (names, noun) => {
    if (level === 1) return names;
    if (level === 2) return names.map((name) => `${name} ${name}`);
    return names.map((name) => `${noun} ${name}`);
  };
  const single = calls[0];
  const startCue = level === 1
    ? (urdu ? `آہستہ سے بولیں، ${single}۔` : `Try a gentle “${single}”.`)
    : level === 2
      ? (urdu ? `پہلے ${single}، پھر ایک بار اور۔` : `Start with “${single}”, then repeat it.`)
      : (urdu ? `پہلے ${subject}، پھر اس کی آواز۔` : `First say “${subject}”, then the sound.`);
  return {
    accepted: phrases(calls, subject), clue, startCue,
    ...(roman ? { roman: phrases(roman, romanSubject) } : {}),
  };
}

const natureItems = [1, 2, 3].flatMap((level) => sources.map(({ icon, en, ur }) => ({
  id: `nature_${icon}_${level}`, icon, level, mode: 'nature',
  en: model(en, level, 'en'), ur: model(ur, level, 'ur'),
})));

module.exports = { natureItems };
