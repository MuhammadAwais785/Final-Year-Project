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
 *    otherwise one letter missing or added after the same first letter ("aple" vs "apple") → 60;
 *    a swapped letter ("while" for "white", "mouse" for "house", "bonana") never passes
 *  - No match                                      → 0
 */

import { IMITATION, LEVELS } from '../../utils/constants';

// Targets shorter than this need an exact match; longer ones allow one slip.
const MIN_LENGTH_FOR_TYPO = 5;

const URDU_SCRIPT = /[\u0600-\u06FF]/;
const URDU_SHORT_ENDINGS = ['\u06D2', '\u06CC', '\u0648\u06BA']; // ے ی وں

/**
 * Sound-alike key for a NORMALISED Urdu word (BR-3). Whisper spells one spoken word many ways:
 * ح ة → ہ, ث ص → س, ذ ض ظ → ز, ط → ت, a first آ or عا → ا ("ام" and "عام" sound
 * the same as "آم"; heard on the phone); then every ہ that is not the first letter is dropped
 * (Whisper inserts it: "ہرہا", "حرہا" for "ہرا"); doubled letters collapse ("لالل" = "لال").
 * ھ is real aspiration and stays in the key; scoreClarity forgives a MISSING ھ (see below).
 */
export function phoneticKey(word) {
  return word
    .replace(/[\u062D\u0629]/g, '\u06C1')
    .replace(/[\u062B\u0635]/g, '\u0633')
    .replace(/[\u0630\u0636\u0638]/g, '\u0632')
    .replace(/\u0637/g, '\u062A')
    .replace(/^(?:\u0622|\u0639\u0627)/, '\u0627')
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
 * True when `w` is a one-letter slip of `target` (60 points): same first letter and exactly one letter
 * missing or added ("aple" for "apple"). A swapped letter is a different word ("while"/"white",
 * "mouse"/"house", "neela"/"peela", "bonana"), and a missing aspiration ھ ("بورا"/"بھورا") is too (BR-3).
 */
function isSmallSlip(w, target) {
  if (w[0] !== target[0] || Math.abs(w.length - target.length) !== 1 || editDistance(w, target) !== 1) return false;
  return w.replace(/\u06BE/g, '') !== target.replace(/\u06BE/g, '');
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

// Games that require a complete phrase must use the same text folding as the scorer.
export { normalise as normaliseTranscript };

const URDU_PHONEMES = {
  '\u0622': 'a', '\u0627': 'a', '\u0639': 'a', '\u06CC': 'i', '\u06D2': 'i', '\u0648': 'u',
  '\u0628': 'b', '\u067E': 'p', '\u0645': 'm', '\u062A': 't', '\u0679': 't', '\u0637': 't',
  '\u062F': 'd', '\u0688': 'd', '\u0646': 'n', '\u06BA': '', '\u06A9': 'k', '\u0642': 'k',
  '\u06AF': 'g', '\u06C1': '', '\u062D': '', '\u06BE': '', '\u0629': '',
};
const LATIN_PHONEMES = { a: 'a', e: 'i', i: 'i', y: 'i', o: 'u', u: 'u', w: 'u', h: '' };

/**
 * Rough "what it sounds like" key for Sound Imitation levels 1-2 (BR-16): the goal is a similar
 * SOUND, not the exact spelling. Urdu and English letters map to a few phonemes (h ignored,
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

// Pure-vowel spellings per vowel sound (Level 1 single vowels). A bare "A", "I" or "Uh", and "Ha", "Hey",
// "Wow", "Huh", "Yeah", "آپ", are fillers or hallucinations, not the child's sound (BR-16, BR-22).
const VOWEL_FORMS = {
  a: [/^(?:a{2,}h*|ah+)$/, /^[\u0622\u0627\u0639]+\u06BA?$/],
  i: [/^(?:e+|[ei]{2,})$/, /^\u0627?[\u06CC\u06D2]+$/],
  u: [/^(?:o{2,}h*|oh+)$/, /^(?:[\u0622\u0627]?\u0648+|\u06C1\u0648+)$/], // Urdu "ہو"/"آو" are device spellings of او
};

/** 'a' | 'i' | 'u' when a NORMALISED word is a pure vowel sound of that kind, else null. */
function vowelClass(word) {
  return Object.keys(VOWEL_FORMS).find((k) => VOWEL_FORMS[k].some((re) => re.test(word))) ?? null;
}

const CONSONANT_VOWEL = /^[bpmtdnkg][aiu]$/;

/**
 * Level 1 score of one heard word for one target (BR-16). A single vowel target needs a pure vowel word of
 * the same vowel. A consonant+vowel target ("ma") needs that consonant FIRST and a vowel after it, so
 * "Hmm"/"Mm"/"ہم" never pass for ma; "مہ" does because a final ہ is read as ا.
 */
function level1Score(word, tKey) {
  const h = soundKey(word);
  if (!h || !tKey) return 0;
  if (tKey.length === 1) {
    if (vowelClass(normalise(word)) !== tKey) return 0;
    return h === tKey ? 100 : 70;
  }
  if (CONSONANT_VOWEL.test(tKey)) {
    if (h === tKey) return 100;
    // A repeated syllable ("Mama", "ماما" for ma) is still the right sound.
    if (h.length % tKey.length === 0 && h === tKey.repeat(h.length / tKey.length)) return 85;
    return h[0] === tKey[0] && /^.[aiu]{1,2}$/.test(h) && h.includes(tKey[1]) ? 70 : 0;
  }
  return h === tKey ? 100 : 0;
}

/**
 * Level 2 score (BR-16). The targets are doubled syllables ("ba-ba"): the syllable must be heard TWICE,
 * so "maa", "Dad" or "Daddy" never pass for ma-ma / da-da. No edit-distance leniency, but one of the two
 * vowels may be an o/u ("tota" for ta-ta): both consonants must still be right, and "Daddy" still fails.
 */
function level2Score(hKey, tKey) {
  if (!hKey || !tKey) return 0;
  if (hKey === tKey) return 100;
  const half = tKey.length / 2;
  const syllable = tKey.slice(0, half);
  if (!Number.isInteger(half) || syllable + syllable !== tKey) return 0;
  // "ba ba ba": more repeats of the same syllable still count.
  if (hKey.length > tKey.length && hKey.length % syllable.length === 0 && hKey === syllable.repeat(hKey.length / syllable.length)) return 85;
  const [c, v] = syllable;
  if (syllable.length === 2 && /^.[au].[au]$/.test(hKey) && hKey[0] === c && hKey[2] === c && (hKey[1] === v || hKey[3] === v)) return 70;
  // One extra phoneme after the second syllable ("mamas").
  return hKey.startsWith(tKey) && hKey.length === tKey.length + 1 ? 70 : 0;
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

  const isUrdu = URDU_SCRIPT.test(target);
  const targetKey = isUrdu ? phoneticKey(target) : '';
  const words = heard.split(/\s+/);
  // Whisper often cuts one Urdu word in pieces and writes the short vowel at the cut as ی
  // ("کی تاب" for "کتاب"), so short transcripts are also tried joined, with and without that ی.
  if (isUrdu && words.length > 1 && words.length <= 3) {
    words.push(words.join(''), heard.replace(/\u06CC?\s+/g, ''));
  }
  for (const w of words) {
    let score = 0;
    const gap = Math.abs(w.length - target.length);
    if (w === target) score = 100;
    else if (target.length < MIN_LENGTH_FOR_TYPO) {
      // Short words: exact, or the word plus one ending letter (cat → cats). Urdu has no such rule,
      // only a plural/feminine ending: کتا → کتے, کتی, کتوں (but "کتاب" is a different word).
      if (isUrdu) {
        if (URDU_SHORT_ENDINGS.some((end) => w === target + end)) score = 85;
      } else if (w.length === target.length + 1 && w.startsWith(target)) score = 85;
    } else if (gap <= 1 && (w.startsWith(target) || target.startsWith(w))) score = 85;
    else if (isSmallSlip(w, target)) score = 60;
    // Urdu targets only: same sound, different spelling (device: ہرا heard as حرہا, ہرہا).
    if (score < 85 && isUrdu) {
      const key = phoneticKey(w);
      if (key === targetKey) score = 85;
      // The child's word has ھ and the transcript lost it: گھر was written "گر" for 7 of 10 adults
      // in our test. One way only: گھر is never accepted for گر.
      else if (targetKey.includes('\u06BE') && key === targetKey.replace(/\u06BE/g, '')) score = 70;
    }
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

    let score = 0;
    if (level === 1 || level === 2) {
      // Levels 1-2 score by SOUND (BR-16); the word rules below would pass "Mat" for ma or "Dad" for da-da.
      if (words.includes(target)) score = 100;
      const tKey = soundKey(rawTarget);
      if (level === 1) {
        for (const w of words) score = Math.max(score, level1Score(w, tKey));
      } else {
        for (const k of [...words.map(soundKey), soundKey(heard)]) score = Math.max(score, level2Score(k, tKey));
      }
    } else {
      score = scoreClarity(transcript, rawTarget).score;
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
