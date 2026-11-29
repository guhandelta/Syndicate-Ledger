import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// A page to look at the harbor props on their own: npx vite scripts/prop-viewer (or build it into one file with
// npx vite build scripts/prop-viewer --config scripts/prop-viewer/vite.config.ts).
export default defineConfig({
  root: __dirname,
  plugins: [viteSingleFile()],
  build: { outDir: 'dist', emptyOutDir: true },
  server: { fs: { allow: ['../..'] } },
});
