# NexLand PWA (этап 1)

Устанавливаемое веб-приложение (PWA) сервера NexLand: профиль игрока с привязкой ника,
карточка города Towny и лента новостей. Этап 1 — только чтение: приложение не пишет
ничего на игровой сервер.

Состав: клиент `pwa/src` (Vite + React + TypeScript + vite-plugin-pwa) и
read-only коллектор `pwa/server` (Node), который читает плоские файлы Towny,
NPC-аккаунты Essentials и пингует `mc.nexland.cc`.

## Запуск

```bash
cd pwa
npm install

# коллектор (API + статика), порт 8787 по умолчанию
npm run server:dev          # разработка, watch
PWA_DIST_DIR=./dist npm run server:start   # прод: раздаёт собранный клиент

# клиент
npm run dev                 # дев-сервер Vite на :5173, /api проксируется на :8787
npm run build               # прод-сборка в dist/ (manifest + service worker)
npm run typecheck           # tsc для клиента и коллектора
npm test                    # юнит-тесты парсеров Towny/Essentials
```

Прод-режим одной командой: собрать клиент, затем поднять коллектор с `PWA_DIST_DIR=./dist` —
один порт отдаёт и статику, и `/api/*`.

## Конфигурация коллектора

Все переменные окружения (необязательные значения по умолчанию):

| Переменная | По умолчанию | Назначение |
|---|---|---|
| `PORT` | `8787` | порт коллектора |
| `SECRET_SFTP_HOST` / `SFTP_HOST` | — | SFTP-хост игрового сервера (приоритетный источник) |
| `SECRET_SFTP_PORT` / `SFTP_PORT` | `22` | SFTP-порт |
| `SECRET_SFTP_USER` / `SFTP_USER` | — | SFTP-пользователь |
| `SECRET_SFTP_PASSWORD` / `SFTP_PASSWORD` | — | SFTP-пароль |
| `SECRET_PTERODACTYL_API_KEY` / `PTERODACTYL_API_KEY` | — | ключ Pterodactyl Client API (запасной источник) |
| `PTERODACTYL_URL` | `https://control.play2go.cloud` | адрес панели |
| `PTERODACTYL_SERVER_ID` | `ef50a4b3` | идентификатор сервера |
| `MC_PING_HOST` / `MC_PING_PORT` | `mc.nexland.cc` / `25565` | цель status-ping |
| `TOWNS_CACHE_TTL_MS` | `600000` | кэш `/api/towns` (10 минут) |
| `STATUS_CACHE_TTL_MS` | `60000` | кэш `/api/status` (1 минута) |
| `PWA_DIST_DIR` | — | каталог статики (напр. `./dist`); без него раздаётся только API |

Источники: если заданы SFTP-переменные, коллектор читает файлы по SFTP; при недоступности
SFTP (панель может переносить узел) автоматически переключается на Pterodactyl API —
те же файлы по HTTPS. Оба транспорта выполняют только list/read.

## API

- `GET /api/status` — статус `mc.nexland.cc` (онлайн, игроки, MOTD, версия).
- `GET /api/towns` — города: мэр, основание, homeBlock, флаги, жители с рангами и
  lastOnline, банк (Essentials NPC `town-*`), участки занято/лимит, всего занято.
- `GET /api/news` — содержимое `server/news.json` (`{id,date,title,body}`).
- `GET /healthz` — проверка живости.

Кэш с устареванием: при сбое обновления отдаётся последняя успешная копия.

## Данные и секреты

Секреты (SFTP/Pterodactyl) существуют только в процессе коллектора. Клиентский бандл
обращается исключительно к собственным `/api/*`; проверка `grep` по бандлу — часть приёмки
(критерий 8 спецификации). Игровой сервер не изменяется: только чтение файлов и status-ping.

## Новости

Редактируйте `pwa/server/news.json` — массив `{id, date, title, body}`; содержимое
перечитывается при перезапуске коллектора.

## Деплой

Этап 1 хостится на предпросмотре (hosted URL песочницы). Прод-деплой на 45.66.228.12 —
после открытия SSH-доступа к хосту сайта (см. спецификацию, раздел 6).

## CI

`.github/workflows/pwa.yml` — на изменения в `pwa/**`: `npm run typecheck`, `npm test`,
`npm run build`.
