<p align="center">
  <img src="docs/images/icon.png" width="96" alt="Иконка ITMO.Widgets" />
</p>

<h1 align="center">ITMO.Widgets Feedback</h1>

<p align="center">
  <strong>Обратная связь ITMO.Widgets</strong>
  <br />
  Сообщения об ошибках, идеи и голосование за них на fb.widgets.alllexey.dev
</p>

<p align="center">
  <a href="https://fb.widgets.alllexey.dev"><strong>Открыть форму</strong></a> ·
  <a href="https://github.com/alllexey-dev/ITMO.Widgets">Приложение</a> ·
  <a href="https://t.me/itmowidgets">Telegram</a>
</p>

Сайт обратной связи приложения [ITMO.Widgets](https://github.com/alllexey-dev/ITMO.Widgets). Его открывает
"Обратная связь" в приложении, а можно зайти и напрямую.

## Что умеет

- **Сообщить об ошибке**: текст, скриншоты и записи экрана. Входить никуда не нужно.
- **Предложить идею** или написать что-то ещё.
- **Голосовать за идеи**, которые разработчик опубликовал.
- **Модерация** на `/admin`: разбор сообщений и публикация идей.

Приложение открывает форму с уже заполненным контекстом:
`https://fb.widgets.alllexey.dev/?kind=bug&platform=android&version=2.3.0&device=Pixel%208`
(`kind`: `bug`, `idea`, `other`; `platform`: `android`, `ios`, `web`).

## Данные и доверие

- Публичная часть работает без входа. Каждый запрос, кроме GET, требует заголовок `X-Feedback-Csrf: 1`.
- Голос привязан к анонимной cookie `fb_voter`; с одного адреса за идею считается не больше 25 голосующих.
  Адреса хранятся только как HMAC с ключом `FEEDBACK_SECRET`.
- Ограничения: 5 сообщений за 10 минут и 60 голосов в минуту с одного адреса.
- Вложения: тип определяется по содержимому (PNG, JPEG, GIF, WebP, HEIC, AVIF, MP4, MOV, WebM), картинки
  до 15 МБ, видео до 100 МБ, не больше 6 файлов. Их видят только модераторы, отдаются они с sandbox CSP.
- Модерация: Caddy пропускает `/admin` и `/api/admin/*` через Authelia и добавляет
  `X-Feedback-Proxy-Secret`. Без этого секрета или без группы `admins` приложение отклоняет запрос.

## Экосистема

| Репозиторий | Что это |
|---|---|
| [ITMO.Widgets](https://github.com/alllexey-dev/ITMO.Widgets) | Приложение для Android и iPhone |
| [itmo-widgets-backend](https://github.com/alllexey-dev/itmo-widgets-backend) | Сервер: друзья, приватность, очереди на спорт, отзывы, уведомления |
| [itmo-widgets-web](https://github.com/alllexey-dev/itmo-widgets-web) | Сайт и веб-версия |
| [itmo-widgets-agent](https://github.com/alllexey-dev/itmo-widgets-agent) | Агент для компьютера или сервера: автозапись на спорт без телефона |
| [itmo-mcp](https://github.com/alllexey-dev/itmo-mcp) | MCP-сервер ИТМО для Claude, Codex, Cursor и других ассистентов |
| [my-itmo-api](https://github.com/alllexey-dev/my-itmo-api) | Библиотека для My ITMO и БАРС: Kotlin Multiplatform и Java |
| **itmo-widgets-feedback** (этот репозиторий) | Сайт обратной связи |

## Разработчикам

### Как устроено

- `*.go`: HTTP-сервер (`server.go`), публичный API (`public.go`), модерация (`admin.go`), хранилище SQLite с
  миграциями (`store.go`), вложения и определение типа (`uploads.go`), ограничения частоты (`ratelimit.go`).
- `web/`: React 19, TypeScript и Vite на [Astryx](https://www.npmjs.com/package/@astryxdesign/core). Тема, шапка
  и меню аккаунта общие со всеми сервисами сайта: пакет `@itmo-widgets/frame` из `itmo-widgets-web`, архив лежит
  в `web/vendor`. Собирается в `web/dist` и встраивается в бинарник. `/` - форма с плавающими карточками идей, `/admin` - страница модерации.
  `web/src/lib` - API, форматирование и логика без UI, с тестами vitest.
- `deploy/`: compose-файл стека `feedback`, скрипт выкладки, сайт Caddy и правило Authelia.

### Сборка и тесты

```bash
cd web && npm install && npm run check && npm test && npm run build
docker run --rm -v "$PWD":/src -w /src golang:1.26-alpine sh -c 'go vet ./... && go test ./...'
```

Тестам Go нужен `web/dist`: сначала `npm run build`. Локально бэкенд запускается в `golang:1.26-alpine` с
`FEEDBACK_SECRET`, `FEEDBACK_PROXY_SECRET` и `FEEDBACK_INSECURE_COOKIES=1` (одноразовые значения, не из `.env`)
на порту 8080; `npm run dev` (http://127.0.0.1:5190) проксирует `/api` на него (адрес меняется через
`FEEDBACK_DEV_TARGET`), а с `FEEDBACK_DEV_SECRET` добавляет заголовки, которые ставят Caddy и Authelia, так что работает и
`/admin`. Образ собирает обе части и запускает все проверки: `docker build .`.

Адрес сервиса задаётся при сборке фронтенда: по умолчанию это свой домен (`/`), а для пути на сайте -
`docker build --build-arg FEEDBACK_BASE=/ideas/ .`; этот путь перед сервисом срезает Caddy. На своём домене шапка
ведёт на сайт и не показывает аккаунт: спросить о нём может только сам сайт.

Чтобы обновить общий пакет, соберите его в `itmo-widgets-web/web` (`npm run build:frame`), положите архив в
`web/vendor` и выполните `npm install ./vendor/<архив>`.

### Выкладка

`deploy/deploy.sh` отправляет закоммиченный HEAD в `/mnt/raid/srv/web/feedback` на alllexey.dev, сохраняет
копию базы в `/mnt/raid/backups/deploys/feedback/` и пересобирает контейнер. Вложения остаются в
`data/uploads`.

---

Неофициальный проект, не связан с Университетом ИТМО.
