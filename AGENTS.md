# AGENTS.md

Feedback site of ITMO.Widgets (`fb.widgets.alllexey.dev`). Read `README.md` first.

- UI is built only from `@alllexey/ui` (`~/proj/ui`, rules in its `UX.md`): its components and `m3-` classes, no
  own buttons, fields or dialogs. Missing pieces and library bugs go to the library, not into workarounds here.
- Copy is Russian and short; UI strings may use typography (`—`, `«»`, `…`), code, comments and docs stay ASCII.
- The backend trusts `Remote-*` headers only together with `X-Feedback-Proxy-Secret`; keep it that way.
- Schema changes are new entries in `migrations` (`store.go`); applied entries never change.
- Before calling work done: `cd web && npm run check && npm test && npm run build`, then the Go tests in
  `golang:1.26-alpine` (see README) and a look at `/` and `/admin` in a browser, desktop and 375 px, light and dark.
- Deploying and any server change need the owner's explicit OK.
