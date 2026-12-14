# AGENTS.md

Feedback site of ITMO.Widgets (`fb.widgets.alllexey.dev`). Read `README.md` first.

- UI is React 19 + TypeScript on Astryx (`@astryxdesign/core`) with the theme of the main site
  (`itmo-widgets-web`); the copy lives in `web/src/theme` (see its README: recopy, do not edit). The public frame
  (header, footer, width, typography) follows the main site's public pages. Rules:
  - import Astryx per component (`@astryxdesign/core/Button`), lay out with `VStack`/`HStack`/`Grid`, text with
    `Heading`/`Text`; no own buttons, fields or dialogs;
  - styling is plain CSS files using theme tokens (`var(--...)`); no `stylex.create`, `xstyle`, hex colours,
    inline `<style>` or scripts, or libraries that inject styles;
  - everything must work under the Go CSP (`server.go`) without loosening it; the `layerSlideRules` plugin in
    `vite.config.ts` keeps Astryx's `@position-try` rules in a file;
  - no router: `main.tsx` picks the public page or the lazy `/admin` page by path;
  - logic without UI goes to `web/src/lib` with vitest tests.
- Copy is Russian and short; UI strings may use typography (`—`, `«»`, `…`), code, comments and docs stay ASCII.
- The backend trusts `Remote-*` headers only together with `X-Feedback-Proxy-Secret`; keep it that way.
- Schema changes are new entries in `migrations` (`store.go`); applied entries never change.
- Before calling work done: `cd web && npm install && npm run check && npm test && npm run build`, then the Go
  tests in `golang:1.26-alpine` (see README), `docker build .` (runs all of them) and a look at `/` and `/admin` in
  a browser, desktop and 375 px, light and dark.
- Deploying and any server change need the owner's explicit OK.
