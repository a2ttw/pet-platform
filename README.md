# Питомец

Платформа цифровых карточек домашних животных: владельцы ведут анкеты питомцев, администраторы проверяют данные и файлы, а пользователи общаются, оставляют отзывы и отправляют жалобы.

- Публичный каталог с поиском, фильтрами и пагинацией.
- Карточки питомцев с фотографиями, ветеринарными документами и статусами достоверности.
- Модерация с отдельными решениями по анкете, фотографиям и документам.
- Жалобы на анкету, комментарий и пользователя с действиями модератора.
- Личные сообщения в реальном времени: один диалог на пару пользователей, доставка через WebSocket.
- Уведомления, админ-панель, справочники и журнал аудита.
- Регистрация с подтверждением email и согласием на обработку персональных данных (152-ФЗ).

## Стек

| Слой | Технологии |
|---|---|
| Клиент | React 19, TypeScript, Webpack 5, чистый CSS |
| API | Node.js, Express 4, TypeScript, Zod |
| База данных | PostgreSQL 16, SQL-миграции, `pg` |
| Аутентификация | JWT access token (15 мин) + refresh token (7 дней, хранится хешем), bcrypt |
| Файлы | Multer, локальное хранилище вне web root, контролируемая выдача |
| Почта | Nodemailer + Mailpit в dev |
| Реальное время | WebSocket (`ws`) на `/api/ws` |
| Инфраструктура | Docker Compose (PostgreSQL, pgAdmin, Mailpit) |
| Тесты | Vitest + Supertest, ESLint, TypeScript |

## Архитектура

```mermaid
flowchart LR
  Browser[Браузер] --> Webpack[webpack-dev-server :3002]
  Webpack -->|"/api/*, /health, /api/ws"| API[Express API :4000]
  API --> DB[(PostgreSQL :5434)]
  API --> Files[Файловое хранилище ./uploads]
  API --> Mail[Mailpit SMTP :1025 / UI :8025]
  API -.->|"message / notification"| Browser
```

В dev-режиме браузер обращается к клиентскому серверу `:3002`, который проксирует API-запросы и WebSocket на `:4000`. Продакшен-сборка клиента формируется в `client/dist`, сервер запускается из `server/dist`.

## Требования

- Node.js 20+ (разработка велась на Node.js 24).
- Docker и Docker Compose — для PostgreSQL, pgAdmin и Mailpit.
- Python 3 — только для генерации ER-диаграмм и DOCX-документов.

## Быстрый старт

```bash
# 1. Зависимости (корень, server, client)
npm run setup

# 2. Окружение
cp .env.example .env          # Windows PowerShell: Copy-Item .env.example .env

# 3. Инфраструктура
docker compose --profile tools up -d    # или: npm run db:tools

# 4. Схема и справочники
npm run db:init

# 5. Демо-данные (необязательно)
npm run seed:activity
npm run seed:notifications

# 6. Приложение
npm run dev:server            # API:    http://localhost:4000/api/v1
npm run dev:client            # сайт:   http://localhost:3002
```

Проект использует локальные порты 3002, 5434 и 5051.

### Демо-учётные записи

| Email | Пароль | Роль |
|---|---|---|
| `demo@example.com` | `Demo12345` | `USER` |
| `admin@example.com` | `Demo12345` | `ADMIN` |

Демо-пользователь создаёт карточки, пишет сообщения и жалуется; администратор модерирует анкеты, файлы, жалобы и справочники.

## Доступы

| Сервис | Адрес |
|---|---|
| Сайт | http://localhost:3002 |
| API | http://localhost:4000/api/v1 |
| Health check | http://localhost:4000/health |
| PostgreSQL | `localhost:5434`, база `pet_platform`, пользователь/пароль `postgres` |
| pgAdmin 4 | http://localhost:5051 (`admin@example.com` / `admin`) |
| Mailpit UI | http://localhost:8025 |
| Mailpit SMTP | `localhost:1025` |

## Переменные окружения

| Переменная | По умолчанию | Назначение |
|---|---|---|
| `DATABASE_URL` | `postgres://postgres:postgres@localhost:5434/pet_platform` | Подключение к PostgreSQL |
| `PORT` | `4000` | Порт API |
| `JWT_SECRET` | `dev-secret-change-me` | Секрет подписи JWT — обязательно заменить в проде |
| `JWT_ACCESS_TTL` | `15m` | Время жизни access token |
| `JWT_REFRESH_TTL` | `7d` | Время жизни refresh token |
| `WEB_BASE_URL` | `http://localhost:3002` | Базовый URL для ссылок в письмах |
| `UPLOAD_DIR` | `./uploads` | Каталог загруженных файлов |
| `SMTP_HOST` / `SMTP_PORT` | `localhost` / `1025` | Mailpit |
| `SMTP_FROM` | `no-reply@pet-platform.local` | Отправитель писем |
| `MAX_PHOTO_BYTES` | `10485760` | Лимит фото (10 МБ) |
| `MAX_DOC_BYTES` | `26214400` | Лимит документа (25 МБ) |
| `PGADMIN_EMAIL` / `PGADMIN_PASSWORD` | `admin@example.com` / `admin` | Вход в pgAdmin |

## Скрипты

| Команда | Что делает |
|---|---|
| `npm run setup` | Устанавливает зависимости корня, сервера и клиента |
| `npm run dev:server` | Запускает API с `tsx watch` |
| `npm run dev:client` | Запускает webpack-dev-server |
| `npm run build` | Собирает server (`tsc`) и client (`webpack --mode production`) |
| `npm run start` | Запускает собранный сервер из `server/dist` |
| `npm run test` | HTTP-тесты API (Vitest + Supertest) |
| `npm run lint` | ESLint для server и client |
| `npm --prefix client run typecheck` | Проверка типов клиента |
| `npm run migrate` | Применяет SQL-миграции |
| `npm run seed` | Загружает справочники |
| `npm run db:init` | Миграции + справочники |
| `npm run seed:activity` | Демо-анкеты, фото, документы, комментарии, диалог, жалобы |
| `npm run seed:notifications` | Демо-уведомления |
| `npm run erd` | Экспорт схемы из `pg_catalog` и рендер ER PNG/SVG |
| `npm run db:up` / `npm run db:tools` | Поднять только БД / БД с pgAdmin и Mailpit |
| `npm --prefix server run test:load` | Нагрузочный прогон каталога |

## Структура проекта

```text
pet-platform/
├── client/
│   ├── public/                 # HTML-шаблон
│   ├── src/
│   │   ├── api.ts              # Типы и HTTP-клиент
│   │   ├── App.tsx             # Маршрутизация
│   │   ├── components/         # Button, Card, Field, Modal, PetModal, ComplaintButton…
│   │   ├── lib/                # Статусы и realtime-подписка
│   │   ├── pages/              # Catalog, Cabinet, Messages, Admin, Help…
│   │   └── styles.css          # Дизайн-система на чистом CSS
│   └── webpack.config.js
├── server/
│   ├── src/
│   │   ├── app.ts              # Express, middleware, роуты
│   │   ├── server.ts           # HTTP-сервер + WebSocket
│   │   ├── realtime.ts         # Рассылка message/notification
│   │   ├── common/             # Безопасность, ошибки, константы
│   │   ├── config/             # Конфигурация из .env
│   │   ├── db/                 # pool, migrate, migrations/*.sql
│   │   ├── middleware/         # auth, owner, error, async
│   │   ├── modules/            # auth, pets, catalog, files, messages, notifications, admin
│   │   └── tests/              # Vitest + Supertest
│   └── scripts/                # Сиды, экспорт схемы, нагрузочный тест
├── scripts/                    # Генерация ERD и DOCX
├── docs/                       # schema.json, ER PNG/SVG, db-schema.md
├── docker-compose.yml
└── .env.example
```

## API

Базовый путь: `/api/v1`. Ответы ошибок имеют единый формат `{ "error": "..." }`. Пагинация и курсоры доступны в каталоге.

| Группа | Эндпоинты |
|---|---|
| Аутентификация | `POST /auth/register`, `GET /auth/verify-email`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `GET/PATCH /auth/me`, `POST /auth/ws-token` |
| Карточки | `GET/POST /pets`, `GET/PATCH/DELETE /pets/:id`, `POST /pets/:id/publish`, `POST /pets/:id/comments` |
| Файлы | `POST /files/upload`, `POST /files/:id/view-token`, `GET /files/:id/content` |
| Фото и документы | `POST /pets/:id/photos`, `PATCH /pets/:id/photos/:photoId/main`, `DELETE /pets/:id/photos/:photoId`, `POST /pets/:id/documents`, `DELETE /pets/:id/documents/:docId` |
| Каталог | `GET /catalog`, `GET /catalog/:id` |
| Модерация | `GET /moderation/queue`, `PATCH /moderation/listings/:id`, `PATCH /moderation/pets/:id/verification`, `PATCH /moderation/photos/:id`, `PATCH /moderation/documents/:id`, `PATCH /moderation/users/:id/block`, `PATCH /moderation/users/:id/unblock` |
| Жалобы | `POST /complaints`, `GET /complaints?status=open\|resolved\|all`, `PATCH /complaints/:id` |
| Сообщения | `POST /dialogs`, `GET /dialogs`, `GET /dialogs/:id/messages`, `POST /dialogs/:id/messages`, `PATCH /dialogs/:id/read` |
| Уведомления | `GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all` |
| Справочники | `GET /dictionaries`; админский CRUD в `/admin/dictionaries/:type` |
| Админка | `GET /admin/users`, `GET /admin/pets`, `GET /admin/audit` |

WebSocket: `WS /api/ws?token=...` — события `message` и `notification`. Токен выдаёт `POST /auth/ws-token`.

## Модель данных и модерация

- 23 таблицы, 33 внешнеключевые колонки. Схема экспортируется из `pg_catalog`: `docs/schema.json`, `docs/ER_actual.png`, `docs/ER_actual.svg`.
- Миграции `001_init.sql` … `008_dialog_pair_unique.sql` хранятся в `server/src/db/migrations/`.
- У питомца — одна верификация и одна анкета; у анкеты — статус `DRAFT/PENDING/PUBLISHED/REJECTED/ARCHIVED`.
- До 10 фотографий и до 20 ветеринарных документов на питомца; одна главная фотография; файлы проверяются по MIME-типу и размеру.
- Статусы достоверности: `PENDING`, `CONFIRMED`, `REJECTED`. Проверяются прививки, стерилизация и дрессировка; наличие фото/документов показывается отдельно.
- Любое изменение карточки, загрузка/удаление фото или документа, смена главного фото возвращают анкету на `PENDING` и сбрасывают статусы — уже одобренные данные нельзя подменить незаметно.
- Публикация разрешена, только когда все проверяемые статусы подтверждены.
- Жалобы: цели `LISTING`, `COMMENT`, `USER`; действия — `NONE`, `HIDE_LISTING`, `HIDE_COMMENT`, `BLOCK_USER`.
- Удаление карточки мягкое (`pet.deleted_at`): анкета скрывается, данные остаются в базе.
- Диалог уникален для пары пользователей (`dialog.user_low`, `dialog.user_high`).

## Роли

| Роль | Возможности |
|---|---|
| Гость | Каталог, публичные анкеты, помощь |
| `USER` | Личный кабинет, карточки, файлы, комментарии, диалоги, жалобы, уведомления |
| `MODERATOR` / `ADMIN` | Всё пользовательское плюс модерация, достоверность, жалобы, пользователи, справочники, аудит |

Права проверяются на сервере в middleware.

## Тестирование и качество

```bash
npm run test                         # 21 HTTP-тест
npm run lint                         # ESLint server + client
npm run build                        # tsc + webpack
npm --prefix client run typecheck    # TypeScript без сборки
npm --prefix server run test:load    # нагрузка на каталог
npm run erd                          # актуальная схема БД
```

Тесты покрывают регистрацию, каталог, файлы, модерацию, публикацию, жалобы, диалоги, WebSocket-доставку, повторную модерацию, мягкое удаление и удаление файлов.

## Развёртывание

Docker Compose поднимает инфраструктуру (PostgreSQL, pgAdmin, Mailpit). API и клиент запускаются локально или из собранных артефактов:

```bash
npm run build
npm run start                 # server/dist
# client/dist — отдать статическим сервером и проксировать /api на API
```

Для production необходимо обязательно заменить `JWT_SECRET`, настроить `DATABASE_URL`, SMTP и `WEB_BASE_URL`. Образы API и клиента в Docker Hub в текущей версии не публикуются.
