import { defineConfig } from 'vite'

// Pages reports /minoky without the slash needed by the model and texture loaders.
const base = process.env.PAGES_BASE_PATH || '/minoky'

export default defineConfig({
  base: base.endsWith('/') ? base : `${base}/`,
})
