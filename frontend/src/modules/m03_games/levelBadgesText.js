import { LEVELS } from '../../utils/constants';

// Spoken labels for the level pills (FR-9). One language per screen, so only the child's is used.
export const LEVEL_TEXT = {
  en: { level: (n) => `Level ${n}`, locked: (n) => `Level ${n}, locked` },
  ur: { level: (n) => `لیول ${n}`, locked: (n) => `لیول ${n}، بند` },
};

// Current level label for the game tile's spoken label; unknown languages fall back to English.
export const levelSummary = (level, language) => (LEVEL_TEXT[language] ?? LEVEL_TEXT.en).level(level);

// Game tiles and the star map share the same locked/current rules.
export function levelStates(level, unlocked) {
  if (!LEVELS.includes(level)) return [];
  const open = Array.isArray(unlocked) ? unlocked : [];
  return LEVELS.map((n) => ({ n, current: n === level, locked: n !== level && !open.includes(n) }));
}
