import { svelte } from '@sveltejs/vite-plugin-svelte'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const aqui = (p) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
  root: aqui('.'),
  base: './',
  plugins: [svelte()],
  worker: { format: 'es' },
  build: {
    outDir: aqui('../portatil'),
    emptyOutDir: true,
    chunkSizeWarningLimit: 4000,
    rollupOptions: { input: ['gdv.html', 'cm.html', 'pierre.html'].map(aqui) },
  },
})
