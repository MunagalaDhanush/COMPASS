import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** Some hosts reject a page that contains the raw replacement character, so write it as an escape. */
const escapeReplacement: Plugin = { name: 'escape-replacement', closeBundle() { const page = 'dist-single/index.html'; writeFileSync(page, readFileSync(page, 'utf8').split(String.fromCharCode(0xfffd)).join('\\uFFFD')); } };
/** `npm run build:single` packs the whole site into one HTML file. It runs the database on the page itself, because a single file has no worker. */
export default defineConfig(({ mode }) => ({
  server: { proxy: { '/api': 'http://localhost:8787' } }, plugins: [react(), ...(mode === 'single' ? [viteSingleFile(), escapeReplacement] : [])],
  resolve: { alias: { '@db': fileURLToPath(new URL(mode === 'single' ? './src/lib/db-page.ts' : './src/lib/db-worker.ts', import.meta.url)) } },
  worker: { format: 'es' as const }, build: { chunkSizeWarningLimit: 6000 },
}));
