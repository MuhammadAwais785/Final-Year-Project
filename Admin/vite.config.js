import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { defineConfig, normalizePath } from 'vite'

const local = createRequire(import.meta.url)
const folder = path => normalizePath(fileURLToPath(new URL(path, import.meta.url)))
const fonts = folder('../frontend/src/assets/fonts')
const licenses = folder('../frontend/src/assets/licenses')

// Only the static game prompts are public. No backend runtime or user data
// is imported by the browser. A new server start or build refreshes the list.
const { namingItems } = local('../backend/src/shared/namingCatalog.js')
const { colourItems } = local('../backend/src/shared/colourCatalog.js')
const words = [...namingItems, ...colourItems].map(({ id, skill, en, ur, level, minAge, swatch }) => ({
  id, category: skill || 'colours', level, minAge, swatch,
  en: { accepted: en.accepted, clue: en.clue },
  ur: { accepted: ur.accepted, roman: ur.roman || [], clue: ur.clue },
}))

export default defineConfig({
  define: { __PUBLIC_WORDS__: JSON.stringify(words) },
  resolve: { alias: { '@fonts': fonts, '@licenses': licenses } },
  server: {
    host: '127.0.0.1',
    port: 5173,
    fs: { allow: [folder('./'), fonts, licenses] },
  },
})
