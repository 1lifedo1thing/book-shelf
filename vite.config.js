import { defineConfig } from 'vite'
import { resolve } from 'node:path'
export default defineConfig({
  build: {
    lib: { entry: resolve(import.meta.dirname, 'src/book-shelf.js'), formats: ['es'], fileName: () => 'book-shelf.js' },
    minify: 'oxc',
    sourcemap: true,
  },
})
