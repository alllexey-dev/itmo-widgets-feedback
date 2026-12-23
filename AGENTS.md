# AGENTS.md

Feedback site of ITMO.Widgets (`https://widgets.alllexey.dev/ideas/`, a service of the site). Read `README.md` first.

- UI is React 19 + TypeScript on Astryx (`@astryxdesign/core`). The theme, the site header, the account menu and the
  page start come from `@itmo-widgets/frame`, built in `itmo-widgets-web/web/frame` and vendored as a tarball in
  `web/vendor` (README: how to update); change them there, never here. Rules:
  - import Astryx per component (`@astryxdesign/core/Button`), lay out with `VStack`/`HStack`/`Grid`, text with
    `Heading`/`Text`; no own buttons, fields or dialogs;
  - styling is plain CSS files using theme tokens (`var(--...)`); no `stylex.create`, `xstyle`, hex colours,
    inline `<style>` or scripts, or libraries that inject styles;
  - everything must work under the Go CSP (`server.go`) without loosening it; the `framePage` plugin of the
    shared package keeps Astryx's `@position-try` rules in a file;
  - addresses of the service go through `here()` and `BASE` (`web/src/base.ts`): it lives under `/ideas/`, and Caddy
    strips that path before the Go server;
  - no router: `main.tsx` picks the public page or the lazy `/admin` page by path;
  - logic without UI goes to `web/src/lib` with vitest tests.
- Copy is Russian and short; UI strings may use typography (`—`, `«»`, `…`), code, comments and docs stay ASCII.
- The server answers only to requests with the site's `X-IW-Secret` (`/healthz` aside) and believes `X-IW-User` and
  `X-IW-Role` only from them; moderation needs the role `moderator`. Keep it that way.
- Schema changes are new entries in `migrations` (`store.go`); applied entries never change.
- Before calling work done: `cd web && npm install && npm run check && npm test && npm run build`, then the Go
  tests in `golang:1.26-alpine` (see README), `docker build .` (runs all of them) and a look at `/ideas/` and `/ideas/admin` in
  a browser, desktop and 375 px, light and dark.
- Deploying and any server change need the owner's explicit OK.
