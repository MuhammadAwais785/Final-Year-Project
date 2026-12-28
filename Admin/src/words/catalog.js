// Use the original labels for display. Normalise only the search index.
function normalise(text) {
  return text.normalize('NFKC').toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/ي/g, 'ی').replace(/ك/g, 'ک').trim().replace(/\s+/g, ' ')
}

export const categories = ['naming_objects', 'naming_animals', 'naming_food', 'colours', 'sounds']
export const levels = [1, 2, 3]

export function createCatalog(rows) {
  return rows.map(row => {
    const word = row.draft || row.published
    const variants = [row.published, row.draft].filter(Boolean).flatMap(({ en, ur }) => [
      ...en.accepted, ...ur.accepted, ...ur.roman, ...en.variants, ...ur.variants, ...en.phonemes, ...ur.phonemes,
    ])
    return { ...word, ...row, variants: variants.map(normalise) }
  }).sort((a, b) => a.en.accepted[0].localeCompare(b.en.accepted[0], 'en'))
}

export function findWords(entries, { query, category, level, status }) {
  const term = normalise(query)
  return entries.filter(word => (!category || word.category === category) &&
    (!status || (status === 'draft' ? word.draft : status === 'active' ? word.active : word.published && !word.active)) &&
    (!level || String(word.level) === level) && word.variants.some(variant => variant.includes(term)))
}
