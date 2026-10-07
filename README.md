# itmo-widgets-feedback

Feedback site of ITMO.Widgets at https://fb.widgets.alllexey.dev: users report problems (with screenshots and
screen recordings), suggest ideas and vote on the ideas the developer has published. Moderation is at `/admin`.

## Layout

- `*.go`: HTTP server (`server.go`), public API (`public.go`), moderation (`admin.go`), SQLite store with
  migrations (`store.go`), attachment storage and type sniffing (`uploads.go`), rate limits (`ratelimit.go`).
- `web/`: Svelte 5 + Vite + TypeScript on `@alllexey/ui`, built into `web/dist` and embedded into the binary.
  `/` is the form with the floating idea cards, `/admin` the moderation page.
- `deploy/`: compose file of the `feedback` stack, the deploy script, the Caddy site and the Authelia rule.

## Trust model

- Public API: no login. Every non-GET request needs `X-Feedback-Csrf: 1`. Votes are tied to an anonymous
  `fb_voter` cookie; at most 25 voters behind one address count per idea. Addresses are stored only as an HMAC
  keyed with `FEEDBACK_SECRET`. Submissions are limited to 5 per 10 minutes per address, votes to 60 per minute.
- Attachments: the type is sniffed from the content (PNG, JPEG, GIF, WebP, HEIC, AVIF, MP4, MOV, WebM), images up
  to 15 MB and videos up to 100 MB, at most 6 files. They are served only to moderators, with a sandbox CSP.
- Moderation: Caddy sends `/admin` and `/api/admin/*` through Authelia and then adds `X-Feedback-Proxy-Secret`.
  The app refuses admin requests without that secret or without the `admins` group.

## Linking from the app

The app can open the form with context filled in:
`https://fb.widgets.alllexey.dev/?kind=bug&platform=android&version=2.3.0&device=Pixel%208`
(`kind`: `bug`, `idea`, `other`; `platform`: `android`, `ios`, `web`).

## Develop

```bash
cd web && npm install && npm run check && npm test && npm run build
docker run --rm -v "$PWD":/src -w /src golang:1.26-alpine sh -c 'go vet ./... && go test ./...'
```

Go tests need `web/dist` (run `npm run build` first). Locally the backend runs in `golang:1.26-alpine` with
`FEEDBACK_SECRET`, `FEEDBACK_PROXY_SECRET` and `FEEDBACK_INSECURE_COOKIES=1`; `npm run dev` proxies `/api` to it,
and with `FEEDBACK_DEV_SECRET` set it adds the headers Caddy and Authelia would add, so `/admin` works too.
The image builds both and runs all checks: `docker build .`.

## Deploy

`deploy/deploy.sh` ships the committed HEAD into `/mnt/raid/srv/web/feedback` on alllexey.dev, backs up the
database into `/mnt/raid/backups/deploys/feedback/` and rebuilds the container. Uploads stay in `data/uploads`.
