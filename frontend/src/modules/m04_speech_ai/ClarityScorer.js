/**
 * M04 — Speech AI: Clarity Scorer
 *
 * Compares what the child said (transcript) to the expected word and returns
 * a clarity score from 0 to 100. Works for both English and Urdu (BR-3).
 *
 * Scoring rules (simple, no external API needed — runs fully on device):
 *  - Exact match                                   → 100
 *  - Targets of 4 letters or fewer: only the word plus one ending letter
 *    ("cat" → "cats")                              → 85; anything else → 0
 *  - Targets of 5+ letters: one letter more or less at the end ("appl", "apples") → 85,
 *    otherwise edit distance ≤ 1 ("aple" vs "apple") → 60
 *  - No match                                      → 0
 */

import { IMITATION, LEVELS } from '../../utils/constants';

// Targets shorter than this need an exact match; longer ones allow one slip.
const MIN_LENGTH_FOR_TYPO = 5;

/** Collapse consecutive identical characters ("aaa" → "a", "maaa" → "ma") for phoneme checks. */
function squeezeRepeats(word) {
  return word.replace(/(.)\1+/g, '$1');
}

const URDU_SCRIPT = /[\u0600-\u06FF]/;

/**
 * Sound-alike key for a NORMALISED Urdu word (BR-3). Whisper spells one spoken word many ways:
 * ح ھ → ہ, ث ص → س, ذ ض ظ → ز, ط → ت, ة → ہ; then every ہ that is not the first letter is dropped
 * (it inserts aspiration: "ہرہا", "حرہا" for "ہرا"); doubled letters collapse ("لالل" = "لال").
 */
export function phoneticKey(word) {
  return word
    .replace(/[\u062D\u06BE\u0629]/g, '\u06C1')
    .replace(/[\u062B\u0635]/g, '\u0633')
    .replace(/[\u0630\u0636\u0638]/g, '\u0632')
    .replace(/\u0637/g, '\u062A')
    .replace(/(?!^)\u06C1/g, '')
    .replace(/(.)\1+/g, '$1');
}

/** Levenshtein edit distance between two strings (small words only). */
function editDistance(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = [];
  for (let i = 0; i <= m; i++) {
    dp.push([]);
    for (let j = 0; j <= n; j++) {
      dp[i].push(i === 0 ? j : j === 0 ? i : 0);
    }
  }
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

/**
 * Normalise a word for comparison (BR-3). English: lowercase, punctuation removed.
 * Urdu: Whisper spells the same sound several ways, so we fold the variants together:
 * diacritics (zer/zabar/pesh/shadd) dropped, ي/ى → ی, ك → ک, ه/ۀ/ۂ/ە → ہ, أ/إ/ٱ → ا, a word-final ہ → ا
 * ("کیلہ" = "کیلا"), the Urdu full stop ۔ and a trailing filler "ہے" ("کیلہ ہے" = "کیلا") removed.
 */
function normalise(word) {
  if (!word) return '';
  const words = word
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '') // Arabic/Urdu diacritics
    .replace(/[\u064A\u0649]/g, '\u06CC') // ي ى → ی
    .replace(/\u0643/g, '\u06A9') // ك → ک
    .replace(/[\u0647\u06C0\u06C2\u06D5]/g, '\u06C1') // ه ۂ ە → ہ
    .replace(/[\u0623\u0625\u0671]/g, '\u0627') // أ إ ٱ → ا
    .replace(/[\u060C\u061B\u061F\u06D4]/g, ' ') // ، ؛ ؟ ۔
    .replace(/[^a-z0-9\u0600-\u06FF\s]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.replace(/\u06C1$/, '\u0627')); // final ہ → ا
  // "ہے" ("is") after the word is filler; a lone "ہے" is kept.
  if (words.length > 1 && words[words.length - 1] === '\u06C1\u06D2') words.pop();
  return words.join(' ');
}

const URDU_PHONEMES = {
  '\u0622': 'a', '\u0627': 'a', '\u0639': 'a', '\u06CC': 'i', '\u06D2': 'i', '\u0648': 'u',
  '\u0628': 'b', '\u067E': 'b', '\u0645': 'm', '\u062A': 't', '\u0679': 't', '\u0637': 't',
  '\u062F': 'd', '\u0688': 'd', '\u0646': 'n', '\u06BA': 'n', '\u06A9': 'k', '\u0642': 'k',
  '\u06AF': 'g', '\u06C1': '', '\u062D': '', '\u06BE': '', '\u0629': '',
};
const LATIN_PHONEMES = { a: 'a', e: 'i', i: 'i', y: 'i', o: 'u', u: 'u', w: 'u', p: 'b', h: '' };

/**
 * Rough "what it sounds like" key for Sound Imitation levels 1-2 (BR-16): the goal is a similar
 * SOUND, not the exact spelling. Urdu and English letters map to a few phonemes (p=b, h ignored,
 * vowels folded), spaces/hyphens removed and repeats collapsed ("aa" = "a", "bbaa" = "ba").
 */
export function soundKey(text) {
  const norm = normalise(text)
    .replace(/\u0627\u06CC/g, '\u06CC') // ای → ی
    .replace(/\u0627\u0648/g, '\u0648') // او → و
    .replace(/ea/g, 'e');
  let out = '';
  for (const ch of norm) {
    if (/\s/.test(ch)) continue;
    const ph = ch in URDU_PHONEMES ? URDU_PHONEMES[ch] : ch in LATIN_PHONEMES ? LATIN_PHONEMES[ch] : ch;
    out += ph;
  }
  return out.replace(/(.)\1+/g, '$1');
}

/** Sound-level score (0/55/70/100) of one heard key against one target key. */
function soundScore(h, t) {
  if (!h || !t) return 0;
  if (h === t) return 100;
  const [long, short] = h.length >= t.length ? [h, t] : [t, h];
  // One extra phoneme around the target ("au" for "u", "ba" for "b"); a single-phoneme target
  // only tolerates an extra "a" so that "ai" does not pass for "a".
  if (long.length === short.length + 1 && long.includes(short)) {
    const extra = long.startsWith(short) ? long.slice(-1) : long[0];
    if (short.length >= 2 || extra === 'a') return 70;
  }
  // Same first sound, one slip after it ("m" vs "n" stays different).
  if (t.length >= 3 && h[0] === t[0] && editDistance(h, t) <= 1) return 55;
  return 0;
}

/**
 * scoreClarity(transcript, expectedWord) → { score: 0–100, label: string }
 *
 * @param {string} transcript   - What the speech engine heard
 * @param {string} expectedWord - The word the child should say
 * @returns {{ score: number, label: 'perfect'|'good'|'no_match' }}
 */
export function scoreClarity(transcript, expectedWord) {
  const heard = normalise(transcript);
  const target = normalise(expectedWord);

  if (!heard || !target) return { score: 0, label: 'no_match' };

  // Exact match
  if (heard === target) return { score: 100, label: 'perfect' };

  // Check each word in a multi-word transcript — keep the BEST score across all words.
  // (Early return caused "I see apple" → 'see' scored 40 before 'apple' was checked.)
  let bestScore = 0;
  let bestLabel = 'no_match';

  const words = heard.split(/\s+/);
  for (const w of words) {
    let score = 0;
    const gap = Math.abs(w.length - target.length);
    if (w === target) score = 100;
    else if (target.length < MIN_LENGTH_FOR_TYPO) {
      // Short words: exact, or the word plus one ending letter (cat → cats)
      if (w.length === target.length + 1 && w.startsWith(target)) score = 85;
    } else if (gap <= 1 && (w.startsWith(target) || target.startsWith(w))) score = 85;
    else if (editDistance(w, target) <= 1) score = 60;
    // Urdu targets only: same sound, different spelling (device: ہرا heard as حرہا, ہرہا).
    if (score < 85 && URDU_SCRIPT.test(target) && phoneticKey(w) === phoneticKey(target)) score = 85;
    if (score > bestScore) {
      bestScore = score;
      bestLabel = score === 100 ? 'perfect' : 'good';
    }
    if (bestScore === 100) break; // perfect — no need to check further
  }

  return { score: bestScore, label: bestLabel };
}

/**
 * Return the passing clarity score threshold for a Sound Imitation level (BR-16).
 * Level 1 (phoneme/sound) is soft (40); Level 2 (syllable) is 50; Level 3 (word) is 60.
 *
 * @param {number} [level=1] - 1, 2, or 3 from LEVELS
 * @returns {number}
 */
export function imitationPassThreshold(level = LEVELS?.[0] ?? 1) {
  if (level === 1) return IMITATION?.PHONEME_PASS ?? 40;
  if (level === 2) return IMITATION?.SYLLABLE_PASS ?? 50;
  return IMITATION?.WORD_PASS ?? 60;
}

/**
 * Score a Sound Imitation attempt across phoneme (1), syllable (2), and word (3) levels (BR-16).
 *
 * @param {string}          transcript       - What the speech engine heard
 * @param {string|string[]} expectedOrAccepted - Target word/sound or array of accepted spellings
 * @param {number}          [level=1]        - 1 (sound), 2 (syllable), or 3 (word)
 * @returns {{ score: number, label: 'perfect'|'good'|'try_again'|'no_match' }}
 */
export function scoreImitation(transcript, expectedOrAccepted, level = LEVELS?.[0] ?? 1) {
  const targets = Array.isArray(expectedOrAccepted) ? expectedOrAccepted : [expectedOrAccepted];
  const heard = normalise(transcript);
  const threshold = imitationPassThreshold(level);

  if (!heard || targets.length === 0) return { score: 0, label: 'no_match' };

  const words = heard.split(/\s+/);
  let bestScore = 0;

  for (const rawTarget of targets) {
    const target = normalise(rawTarget);
    if (!target) continue;

    // 1. Standard clarity rules first (exact = 100, plural/prefix = 85, 5+ typo = 60).
    let score = scoreClarity(transcript, rawTarget).score;

    // 2. Level-specific leniency for short sounds (Level 1) and syllables (Level 2).
    if (score === 0 && level === 1) {
      const targetSqueezed = squeezeRepeats(target);
      for (const w of words) {
        // Vowel stretches / truncated single sounds ("a" or "aaa" for "aa", "maaa" for "ma").
        if (squeezeRepeats(w) === targetSqueezed) {
          score = Math.max(score, 50);
        }
      }
    } else if (score === 0 && level === 2) {
      const targetSqueezed = squeezeRepeats(target);
      for (const w of words) {
        if (squeezeRepeats(w) === targetSqueezed || (target.length >= 4 && editDistance(w, target) <= 1)) {
          score = Math.max(score, 55);
        }
      }
    }

    // 3. Levels 1-2: a similar sound counts even when spelled differently (BR-16).
    if (level === 1 || level === 2) {
      const tKey = soundKey(rawTarget);
      for (const w of [...words, heard]) score = Math.max(score, soundScore(soundKey(w), tKey));
    }

    if (score > bestScore) bestScore = score;
    if (bestScore === 100) break;
  }

  let label = 'no_match';
  if (bestScore === 100) label = 'perfect';
  else if (bestScore >= threshold) label = 'good';
  else if (bestScore > 0) label = 'try_again';

  return { score: bestScore, label };
}
