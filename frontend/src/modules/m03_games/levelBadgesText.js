import { RULES } from '../../../../backend/src/shared/levelProgress';
import { LEVELS } from '../../utils/constants';

// Spoken labels for the level pills (FR-9). One language per screen, so only the child's is used.
export const LEVEL_TEXT = {
  en: { level: (n) => `Level ${n}`, locked: (n) => `Level ${n}, locked`,
    keepPlaying: (n) => `That level is locked. Let's practise Level ${n}!`,
    back: 'My games', unavailable: 'Could not load your level. Go back and try again.',
    next: (n) => `Next round · Level ${n}`, unlocked: (n) => `You unlocked Level ${n}!`,
    progress: (done, total) => `${done} of ${total} learnt`,
    mastered: 'You completed all three levels!',
    streak: `Try to finish with ${RULES.STREAK} in a row!`,
    saving: 'Saving your round…', failed: 'Could not update your level. Ask a grown-up to check storage.',
  },
  ur: { level: (n) => `لیول ${n}`, locked: (n) => `لیول ${n}، بند`,
    keepPlaying: (n) => `یہ لیول ابھی بند ہے۔ آئیں لیول ${n} کی مشق کریں!`,
    back: 'میرے کھیل', unavailable: 'لیول نہیں کھل سکا۔ واپس جا کر دوبارہ کوشش کریں۔',
    next: (n) => `اگلا راؤنڈ · لیول ${n}`, unlocked: (n) => `آپ نے لیول ${n} کھول لیا!`,
    progress: (done, total) => `${total} میں سے ${done} سیکھ لیے`,
    mastered: 'آپ نے تینوں لیول مکمل کر لیے!',
    streak: `آخر میں لگاتار ${RULES.STREAK} درست جواب دینے کی کوشش کریں!`,
    saving: 'راؤنڈ محفوظ ہو رہا ہے…', failed: 'لیول کی معلومات محفوظ نہیں ہو سکیں۔ کسی بڑے سے فون میں جگہ چیک کروائیں۔',
  },
};

// Current level label for the game tile's spoken label; unknown languages fall back to English.
export const levelSummary = (level, language) => (LEVEL_TEXT[language] ?? LEVEL_TEXT.en).level(level);

// Game tiles and the star map share the same locked/current rules.
export function levelStates(level, unlocked) {
  if (!LEVELS.includes(level)) return [];
  const open = Array.isArray(unlocked) ? unlocked : [];
  return LEVELS.map((n) => ({ n, current: n === level, locked: n !== level && !open.includes(n) }));
}
