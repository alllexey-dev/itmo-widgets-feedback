import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";

// `npm run dev` proxies /api to a local backend (`FEEDBACK_INSECURE_COOKIES=1 go run .`). With FEEDBACK_DEV_SECRET
// set, it also adds the headers Caddy and Authelia would add, so /admin works locally.
const target = process.env.FEEDBACK_DEV_TARGET ?? "http://127.0.0.1:8080";
const secret = process.env.FEEDBACK_DEV_SECRET;

export default defineConfig({
  plugins: [svelte()],
  build: { outDir: "dist", emptyOutDir: true, chunkSizeWarningLimit: 400 },
  server: {
    proxy: {
      "/api": {
        target,
        headers: secret ? { "X-Feedback-Proxy-Secret": secret, "Remote-User": "dev-preview", "Remote-Groups": "admins", "Remote-Name": "dev preview" } : {},
      },
    },
  },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
