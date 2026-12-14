/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

// `npm run dev` proxies /api to a local backend (README). With FEEDBACK_DEV_SECRET set, it also adds the
// headers Caddy and Authelia would add, so /admin works locally.
const target = process.env.FEEDBACK_DEV_TARGET ?? 'http://127.0.0.1:8080';
const secret = process.env.FEEDBACK_DEV_SECRET;

const LAYER_RULES_FILE = 'astryx-layer-slide-rules.css';

/**
 * Astryx positions menus, tooltips and popovers with `@position-try` rules that it adds to the document
 * as an inline `<style>` on first use. Astryx skips adding one when an element with its id is already
 * there, so the page links the same rules as a file under that id: the site has no inline styles
 * (the same plugin as in itmo-widgets-web).
 */
function layerSlideRules(): Plugin {
  let css = '';
  let id = '';
  return {
    name: 'astryx-layer-slide-rules',
    async buildStart() {
      // Not among the package's exports: the module is read by its path.
      const file = resolve(import.meta.dirname, 'node_modules/@astryxdesign/core/dist/Layer/layerSlideRules.js');
      const rules = (await import(pathToFileURL(file).href)) as { slideRulesCss: () => string; SLIDE_RULES_ID: string };
      css = rules.slideRulesCss();
      id = rules.SLIDE_RULES_ID;
    },
    configureServer(server) {
      server.middlewares.use(`/${LAYER_RULES_FILE}`, (_request, response) => {
        response.setHeader('Content-Type', 'text/css');
        response.end(css);
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', name: LAYER_RULES_FILE, source: css });
    },
    transformIndexHtml: {
      order: 'post',
      handler(_html, context) {
        const built = Object.values(context.bundle ?? {}).find(
          (file) => file.type === 'asset' && file.names.includes(LAYER_RULES_FILE),
        );
        const href = built ? `/${built.fileName}` : `/${LAYER_RULES_FILE}`;
        return [{ tag: 'link', attrs: { rel: 'stylesheet', id, href }, injectTo: 'head' }];
      },
    },
  };
}

export default defineConfig({
  plugins: [layerSlideRules(), react()],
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
      '/api': {
        target,
        headers: secret
          ? { 'X-Feedback-Proxy-Secret': secret, 'Remote-User': 'dev-preview', 'Remote-Groups': 'admins', 'Remote-Name': 'dev preview' }
          : {},
      },
    },
  },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
