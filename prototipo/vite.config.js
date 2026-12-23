import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  plugins: [
    svelte(),
    {
      // Em file:// o browser recusa scripts de módulo: sai um script clássico.
      name: 'script-classico',
      transformIndexHtml: {
        order: 'post',
        handler: (html) => html.replace('type="module" crossorigin', 'defer').replace(/ crossorigin/g, ''),
      },
    },
  ],
  build: { modulePreload: false, rollupOptions: { output: { format: 'iife' } } },
})
