/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { framePage } from '@itmo-widgets/frame/vite';
import { defineConfig } from 'vite';

// `npm run dev` proxies the API to a local backend (README). With FEEDBACK_DEV_SECRET set, it also adds the
// headers the site's proxy would add for a moderator, so /ideas/admin works locally.
const target = process.env.FEEDBACK_DEV_TARGET ?? 'http://127.0.0.1:8080';
const secret = process.env.FEEDBACK_DEV_SECRET;

// The path of the service on the site; Caddy strips it.
const base = '/ideas/';

export default defineConfig({
  base,
  plugins: [framePage(), react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // The CSP has no data: fonts or styles: keep every asset a file.
    assetsInlineLimit: 0,
    // React and the Astryx components the form needs are about 550 kB before gzip.
    chunkSizeWarningLimit: 600,
  },
  server: {
    port: 5190,
    strictPort: true,
    proxy: {
      [`${base}api`]: {
        target,
        rewrite: (path) => path.slice(base.length - 1),
        headers: secret
          ? { 'X-IW-Secret': secret, 'X-IW-User': '100000', 'X-IW-Role': 'moderator' }
          : {},
      },
    },
  },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
