export const WELCOME_TEXT = {
  en: {
    next: 'Next',
    back: 'Previous page',
    skip: 'Skip intro',
    replay: 'View introduction',
    existing: 'Already have an account?',
    page: (current, total) => `Page ${current} of ${total}`,
    pages: [
      {
        title: 'Little words,',
        accent: 'big moments',
        body: 'Help your child practise speaking in English or Urdu, one word at a time.',
      },
      {
        title: 'See it, say it,',
        accent: 'play again',
        body: 'Name a picture, match a colour or copy a sound in short games you can play together.',
      },
      {
        title: 'Celebrate',
        accent: 'every small win',
        body: 'Set goals for your child and see what they practised this week in your Parent Portal.',
      },
    ],
  },
  ur: {
    next: 'آگے بڑھیں',
    back: 'پچھلا صفحہ',
    skip: 'تعارف چھوڑیں',
    replay: 'تعارف دیکھیں',
    existing: 'پہلے سے اکاؤنٹ ہے؟',
    page: (current, total) => `صفحہ ${current} از ${total}`,
    pages: [
      {
        title: 'چھوٹے چھوٹے لفظ،',
        accent: 'بڑی بڑی خوشیاں',
        body: 'اپنے بچے کے ساتھ اردو یا انگریزی میں ایک ایک لفظ بولنے کی مشق کریں۔',
      },
      {
        title: 'دیکھیں، بولیں،',
        accent: 'پھر سے کھیلیں',
        body: 'مل کر تصویر کا نام بتائیں، رنگ ملائیں یا آواز کی نقل کریں۔',
      },
      {
        title: 'ہر چھوٹی کامیابی',
        accent: 'کی خوشی منائیں',
        body: 'والدین پورٹل میں بچے کے لیے اہداف مقرر کریں اور دیکھیں کہ اس ہفتے اس نے کیا مشق کی۔',
      },
    ],
  },
};
