import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Prototype pages, each one self-contained HTML file, kept apart from the game's build (npm run build:try).
export default defineConfig({
  plugins: [svelte(), viteSingleFile()],
  publicDir: false,
  build: { outDir: 'dist-try', emptyOutDir: true, rollupOptions: { input: 'try/nights-books.html' } },
});
