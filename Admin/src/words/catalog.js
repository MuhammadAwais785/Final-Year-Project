// Use the original labels for display. Normalise only the search index.
function normalise(text) {
  return text.normalize('NFKC').toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/ي/g, 'ی').replace(/ك/g, 'ک').trim().replace(/\s+/g, ' ')
}

const entries = __PUBLIC_WORDS__.map(word => ({
  ...word,
  key: word.category + '/' + word.id,
  variants: [...word.en.accepted, ...word.ur.accepted, ...word.ur.roman].map(normalise),
})).sort((a, b) => a.en.accepted[0].localeCompare(b.en.accepted[0], 'en'))

export const levels = [...new Set(entries.map(item => item.level))].sort((a, b) => a - b)
export const categories = [...new Set(entries.map(item => item.category))]
export const total = entries.length

export function findWords({ query, category, level }) {
  const term = normalise(query)
  return entries.filter(word => (!category || word.category === category) &&
    (!level || String(word.level) === level) && word.variants.some(variant => variant.includes(term)))
}
