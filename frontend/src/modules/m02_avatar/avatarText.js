import { AVATAR } from '../../utils/constants';

/** Doctor customisation wording in English and Urdu (UC-6, BR-9, UI-8). Error messages are kind and for the parent. */
export const AVATAR_TEXT = {
  en: {
    title: 'Doctor customisation',
    loadFailed: 'Could not load the doctor settings. Please try again.',
    intro: "Try a name and background to see what your child will see.",
    hearGreeting: 'Hear greeting',
    playing: 'Playing…',
    noVoice: 'Could not play the greeting. Check the offline voices in your phone’s speech settings.',
    preview: {
      idle: 'Back to resting pose', wave: 'Preview a wave', talk: 'Preview talking without sound',
      listen: 'Preview listening', think: 'Preview thinking', point: 'Preview a hint',
      encourage: 'Preview encouragement', nod: 'Preview a happy nod',
      highFive: 'Preview a high five', attention: 'Preview the attention gesture',
    },
    defaultName: 'Doctor',
    name: "Doctor's name",
    namePlaceholder: 'Doctor',
    background: 'Background colour',
    backgrounds: { none: 'None', sky: 'Sky', peach: 'Peach', mint: 'Mint' },
    save: 'Save',
    saving: 'Saving…',
    saveFailed: 'Could not save. Please try again.',
    errors: {
      nameLength: `Please use ${AVATAR.NAME_MIN} to ${AVATAR.NAME_MAX} letters for the name.`,
      nameChars: 'Please use letters and spaces only.',
      nameOneScript: 'Please write the name in English or in Urdu, not both.',
      nameBlocked: 'Let us pick a kinder name for the Doctor.',
      background: 'Please choose one of the colours.',
    },
  },
  ur: {
    title: 'ڈاکٹر کی ترتیبات',
    loadFailed: 'ڈاکٹر کی ترتیبات نہیں کھل سکیں۔ دوبارہ کوشش کریں۔',
    intro: 'ڈاکٹر کا نام اور پس منظر کا رنگ چنیں۔ بچے کو ڈاکٹر اسی طرح نظر آئے گا۔',
    hearGreeting: 'سلام سنیں',
    playing: 'آواز چل رہی ہے…',
    noVoice: 'سلام سنایا نہیں جا سکا۔ فون کی آواز کی ترتیبات میں آف لائن آوازیں چیک کریں۔',
    preview: {
      idle: 'عام انداز پر واپس جائیں', wave: 'ہاتھ ہلاتے دیکھیں', talk: 'بغیر آواز کے بولتے دیکھیں',
      listen: 'سنتے دیکھیں', think: 'سوچتے دیکھیں', point: 'اشارہ کرتے دیکھیں',
      encourage: 'حوصلہ بڑھاتے دیکھیں', nod: 'خوشی سے سر ہلاتے دیکھیں',
      highFive: 'ہائی فائیو دیکھیں', attention: 'توجہ دلانے کا اشارہ دیکھیں',
    },
    defaultName: 'ڈاکٹر',
    name: 'ڈاکٹر کا نام',
    namePlaceholder: 'ڈاکٹر',
    background: 'پس منظر کا رنگ',
    backgrounds: { none: 'کوئی نہیں', sky: 'آسمانی', peach: 'آڑو', mint: 'پودینی' },
    save: 'محفوظ کریں',
    saving: 'محفوظ ہو رہا ہے…',
    saveFailed: 'محفوظ نہیں ہو سکا۔ براہ کرم دوبارہ کوشش کریں۔',
    errors: {
      nameLength: `نام کے لیے ${AVATAR.NAME_MIN} سے ${AVATAR.NAME_MAX} حروف استعمال کریں۔`,
      nameChars: 'براہ کرم صرف حروف اور خالی جگہ استعمال کریں۔',
      nameOneScript: 'براہ کرم نام انگریزی یا اردو میں لکھیں، دونوں میں نہیں۔',
      nameBlocked: 'آئیے ڈاکٹر کے لیے کوئی اچھا سا نام چنیں۔',
      background: 'براہ کرم کوئی ایک رنگ چنیں۔',
    },
  },
};

/** The name to show on child screens: the saved one, or "Doctor" / "ڈاکٹر" by default. */
export const doctorName = (avatar, language) => avatar?.name || AVATAR_TEXT[language === 'ur' ? 'ur' : 'en'].defaultName;
