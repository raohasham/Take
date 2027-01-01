import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  root: 'studio',
  build: { outDir: '../dist/studio', emptyOutDir: true },
})
