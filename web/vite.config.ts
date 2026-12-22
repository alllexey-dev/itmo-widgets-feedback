/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { framePage } from '@itmo-widgets/frame/vite';
import { defineConfig } from 'vite';

// `npm run dev` proxies /api to a local backend (README). With FEEDBACK_DEV_SECRET set, it also adds the
// headers Caddy and Authelia would add, so /admin works locally.
const target = process.env.FEEDBACK_DEV_TARGET ?? 'http://127.0.0.1:8080';
const secret = process.env.FEEDBACK_DEV_SECRET;

// The address of the service: its own domain by default, a path of the site with FEEDBACK_BASE=/ideas/.
const base = process.env.FEEDBACK_BASE ?? '/';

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
        // Caddy strips the path of the service too.
        rewrite: (path) => path.slice(base.length - 1),
        headers: secret
          ? { 'X-Feedback-Proxy-Secret': secret, 'Remote-User': 'dev-preview', 'Remote-Groups': 'admins', 'Remote-Name': 'dev preview' }
          : {},
      },
    },
  },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
