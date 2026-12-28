/**
 * M04 — Speech AI: Clarity Scorer
 *
 * Compares what the child said (transcript) to the expected word and returns
 * a clarity score from 0 to 100. Works for both English and Urdu (BR-3).
 *
 * Scoring rules (simple, no external API needed — runs fully on device):
 *  - Exact match                                   → 100
 *  - Short Latin words with one ending letter added → 85
 *  - Four-letter Latin words with one inner letter missing → 50 (retry)
 *  - Targets of 5+ letters: one letter more or less at the end ("appl", "apples") → 85,
 *    otherwise one letter missing or added after the same first letter ("aple" vs "apple") → 60;
 *    a swapped letter ("while" for "white", "mouse" for "house", "bonana") never passes
 *  - No match                                      → 0
 */

import { SPEECH, scoringPolicy } from './speechPolicy';

// Longer words permit a single insertion or deletion as a match.
const MIN_LENGTH_FOR_TYPO = 5;

const URDU_SCRIPT = /[\u0600-\u06FF]/;
const URDU_SHORT_ENDINGS = ['\u06D2', '\u06CC', '\u0648\u06BA']; // ے ی وں

/**
 * Sound-alike key for a NORMALISED Urdu word (BR-3). Whisper spells one spoken word many ways:
 * ح ة → ہ, ث ص → س, ذ ض ظ → ز, ط → ت, a first آ or عا → ا ("ام" and "عام" sound
 * the same as "آم" on the phone). Every non-initial ہ is dropped
 * (Whisper inserts it in "ہرہا" and "حرہا" for "ہرا"). Doubled letters collapse.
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

// With a length difference of one, only a single insertion or deletion
// can qualify. Skip the first mismatch and compare the remaining suffix.
function isSmallSlip(word, target) {
  if (word[0] !== target[0] || Math.abs(word.length - target.length) !== 1) return false;
  const [shorter, longer] = word.length < target.length ? [word, target] : [target, word];
  let i = 0;
  while (i < shorter.length && shorter[i] === longer[i]) i++;
  return longer[i] !== '\u06BE' && shorter.slice(i) === longer.slice(i + 1);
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
 * Level 2 uses doubled syllables ("ba-ba"). A single matching syllable gets 50.
 * "Dad" and "Daddy" never pass for da-da. No edit-distance leniency, but one of the two
 * vowels may be an o/u ("tota" for ta-ta): both consonants must still be right, and "Daddy" still fails.
 */
function level2Score(hKey, tKey) {
  if (!hKey || !tKey) return 0;
  if (hKey === tKey) return 100;
  const half = tKey.length / 2;
  const syllable = tKey.slice(0, half);
  if (!Number.isInteger(half) || syllable + syllable !== tKey) return 0;
  // One of two requested syllables earns a retry, never a full match.
  if (hKey === syllable) return 50;
  // "ba ba ba": more repeats of the same syllable still count.
  if (hKey.length > tKey.length && hKey.length % syllable.length === 0 && hKey === syllable.repeat(hKey.length / syllable.length)) return 85;
  const [c, v] = syllable;
  if (syllable.length === 2 && /^.[au].[au]$/.test(hKey) && hKey[0] === c && hKey[2] === c && (hKey[1] === v || hKey[3] === v)) return 70;
  // One extra phoneme after the second syllable ("mamas").
  return hKey.startsWith(tKey) && hKey.length === tKey.length + 1 ? 70 : 0;
}

function labelled(score, threshold) {
  if (score === 0) return { score, label: 'no_match' };
  if (score === 100) return { score, label: 'perfect' };
  return { score, label: score >= threshold ? 'good' : 'try_again' };
}

function scoreWord(word, target, targetKey) {
  if (word === target) return 100;
  if (target.length < MIN_LENGTH_FOR_TYPO) {
    if (targetKey) {
      if (URDU_SHORT_ENDINGS.some((end) => word === target + end)) return 85;
    } else {
      if (word.length === target.length + 1 && word.startsWith(target)) return 85;
      if (target.length === 4 && word.length === 3 && word.endsWith(target[3]) && isSmallSlip(word, target)) return 50;
    }
  } else if (Math.abs(word.length - target.length) <= 1 && (word.startsWith(target) || target.startsWith(word))) {
    return 85;
  }

  // Prefer a phonetic match to a one-letter slip. Missing aspiration is
  // accepted in one direction only (گھر transcribed as گر).
  if (targetKey) {
    const key = phoneticKey(word);
    if (key === targetKey) return 85;
    if (targetKey.includes('\u06BE') && key === targetKey.replace(/\u06BE/g, '')) return 70;
  }
  return target.length >= MIN_LENGTH_FOR_TYPO && isSmallSlip(word, target) ? 60 : 0;
}

const asList = (value) => Array.isArray(value) ? value : [value];

// Fold the transcript once, then compare each alternative to the same words.
// Whisper can split a short Urdu word ("کی تاب" for "کتاب").
export function scoreClarity(transcript, expected, threshold = SPEECH.SCORE_PASS) {
  const heard = normalise(transcript);
  if (!heard) return labelled(0, threshold);
  const words = heard.split(' ');
  let joined;
  let best = 0;
  for (const answer of asList(expected)) {
    const target = normalise(answer);
    if (!target) continue;
    if (heard === target) return labelled(100, threshold);
    const key = URDU_SCRIPT.test(target) ? phoneticKey(target) : null;
    let candidates = words;
    if (key && words.length > 1 && words.length <= 3) {
      joined ??= [...words, words.join(''), heard.replace(/\u06CC?\s+/g, '')];
      candidates = joined;
    }
    for (const word of candidates) {
      best = Math.max(best, scoreWord(word, target, key));
      if (best === 100) return labelled(best, threshold);
    }
  }
  return labelled(best, threshold);
}

/**
 * Return the passing clarity score threshold for a Sound Imitation level (BR-16).
 * Each default is shared with the game policy. A round can use reviewed cutoffs.
 */
export function imitationPassThreshold(level = 1) {
  return scoringPolicy({ task: 'imitation', level }).correct;
}

// L1 requires every token to match. L2 requires the complete pattern.
// L3 uses word matching with the imitation threshold.
export function scoreImitation(transcript, expected, level = 1, policy) {
  const threshold = policy?.correct ?? imitationPassThreshold(level);
  if (level !== 1 && level !== 2) return scoreClarity(transcript, expected, threshold);
  const heard = normalise(transcript);
  if (!heard) return labelled(0, threshold);

  const words = level === 1 ? heard.split(' ') : null;
  const pattern = level === 2 ? soundKey(heard) : null;
  let best = 0;
  for (const answer of asList(expected)) {
    const target = normalise(answer);
    if (!target) continue;
    const key = soundKey(answer);
    let score = 100;
    if (words) {
      for (const word of words) {
        if (word !== target) score = Math.min(score, level1Score(word, key));
        if (score === 0) break;
      }
    } else {
      score = level2Score(pattern, key);
    }
    best = Math.max(best, score);
    if (best === 100) break;
  }
  return labelled(best, threshold);
}
