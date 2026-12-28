export const languages = ['en', 'ur']
export const ages = [3, 4, 5, 6, 7]

export function fieldsFor(word) {
  const fields = {
    category: word?.category ?? 'naming_objects', level: word?.level ?? 1,
    minAge: word?.minAge ?? 3, swatch: word?.swatch ?? '#067080',
    roman: word?.ur.roman.join(' | ') ?? '',
  }
  for (const lang of languages) {
    const mapping = word?.[lang]
    fields[lang] = mapping?.accepted[0] ?? ''
    fields[lang + 'Synonyms'] = mapping?.accepted.slice(1).join(' | ') ?? ''
    fields[lang + 'Clue'] = mapping?.clue ?? ''
    fields[lang + 'Variants'] = mapping?.variants.join(' | ') ?? ''
    fields[lang + 'Phonemes'] = mapping?.phonemes.join(' | ') ?? ''
    fields[lang + 'Audio'] = mapping?.audio ?? ''
  }
  return fields
}

function split(value) {
  return Array.isArray(value) ? value : String(value ?? '').split(/[|,،]/).map(part => part.trim()).filter(Boolean)
}

export function wordFor(fields) {
  function mapping(lang) {
    return {
      accepted: [fields[lang], ...split(fields[lang + 'Synonyms'])],
      clue: fields[lang + 'Clue'], variants: split(fields[lang + 'Variants']),
      phonemes: split(fields[lang + 'Phonemes']), audio: fields[lang + 'Audio'] || null,
    }
  }
  return {
    category: fields.category, level: Number(fields.level), minAge: Number(fields.minAge), swatch: fields.swatch,
    en: mapping('en'), ur: { ...mapping('ur'), roman: split(fields.roman) },
  }
}

export function fieldName(path) {
  const [lang, field] = path.split('.')
  if (!field) return path
  if (field === 'roman') return field
  if (field === 'accepted') return lang
  return lang + field[0].toUpperCase() + field.slice(1)
}

export function describeErrors(errors, t) {
  return Object.entries(errors).map(([key, code]) => {
    const [lang, name] = key.split('.')
    const field = name ? t[lang] + ' · ' + t[name] : t[lang]
    return field + ' — ' + t[code]
  }).join(' / ')
}
