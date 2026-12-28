import { fileURLToPath } from 'node:url'
import { defineConfig, normalizePath } from 'vite'

const folder = path => normalizePath(fileURLToPath(new URL(path, import.meta.url)))
const fonts = folder('../frontend/src/assets/fonts')
const licenses = folder('../frontend/src/assets/licenses')

const welcome = folder('../frontend/src/assets/welcome')
const proxy = { '/api/admin': { target: 'http://127.0.0.1:5000', changeOrigin: false } }

export default defineConfig({
  resolve: { alias: { '@fonts': fonts, '@licenses': licenses, '@welcome': welcome } },
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy,
    fs: { allow: [folder('./'), fonts, licenses, welcome] },
  },
  preview: { proxy },
})
