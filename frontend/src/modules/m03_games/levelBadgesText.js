// Spoken labels for the level pills (FR-9). One language per screen, so only the child's is used.
export const LEVEL_TEXT = {
  en: { level: (n) => `Level ${n}`, locked: (n) => `Level ${n}, locked` },
  ur: { level: (n) => `لیول ${n}`, locked: (n) => `لیول ${n}، بند` },
};

// Current level label for the game tile's spoken label; unknown languages fall back to English.
export const levelSummary = (level, language) => (LEVEL_TEXT[language] ?? LEVEL_TEXT.en).level(level);
