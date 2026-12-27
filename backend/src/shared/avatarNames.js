/**
 * Words a parent cannot use in the Doctor's name (UC-6, BR-9): rude or unsafe in English and Urdu.
 * A small starter list, kept on its own so it is easy to review and extend. Matching is case-insensitive.
 * Long, clearly rude words are caught anywhere (even inside a longer word, or with spaces between letters).
 * Short words that sit inside real names (Hatem, Essex, Shital) are only caught as whole words.
 * To confirm the list with the supervisor.
 */
const BLOCKED_ANYWHERE = ['fuck', 'bitch', 'bastard', 'stupid', 'idiot'];
const BLOCKED_WHOLE_WORD = [
  'dumb', 'ugly', 'hate', 'kill', 'killer', 'moron', 'loser', 'sex', 'sexy', 'porn', 'damn', 'shit',
  'بیوقوف', 'احمق', 'گندا', 'بدتمیز', 'حرامی', 'کمینہ', 'خبیث', 'لعنت', 'مردود', 'بکواس',
];

// Urdu marks (zabar, zer, pesh and similar) are dropped so a marked spelling is still caught.
const MARKS = /[ً-ٰٟ]/g;
// Arabic-keyboard letter forms are folded to the Urdu ones; tatweel (ـ) is dropped.
const FOLD = { 'ي': 'ی', 'ى': 'ی', 'ك': 'ک', 'ه': 'ہ', 'ة': 'ہ', 'ـ': '' };
const normalise = (text) => text.toLowerCase().replace(MARKS, '').replace(/[يىكهةـ]/g, (c) => FOLD[c]);

const WHOLE = BLOCKED_WHOLE_WORD.map(normalise);
const ANYWHERE = BLOCKED_ANYWHERE.map(normalise);

/** True when the text contains a blocked word: a long one anywhere, a short one as a whole word. */
function containsBlockedWord(text) {
  const plain = normalise(String(text ?? ''));
  const words = plain.split(/\s+/).filter(Boolean);
  const tokens = words.every((w) => [...w].length === 1) ? [...words, words.join('')] : words;
  return WHOLE.some((w) => tokens.includes(w)) || ANYWHERE.some((w) => plain.replace(/\s+/g, '').includes(w));
}

module.exports = { BLOCKED_ANYWHERE, BLOCKED_WHOLE_WORD, containsBlockedWord };
