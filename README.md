# Питомец — веб-платформа цифровых карточек животных

Стек строго по ТЗ: React + TypeScript + Webpack (клиент), Node.js + Express + TypeScript (сервер), PostgreSQL, Docker Compose, Git. Интерфейс на русском языке, адаптив 320 / 768 / 1440 px, элементы управления ≥ 44 px. Figma, Tailwind и shadcn/ui не используются.

## Запуск

```powershell
cp .env.example .env
npm run setup
npm run db:up
npm run db:init
npm run dev:server   # http://localhost:4000/api/v1
npm run dev:client   # http://localhost:3002 (3000 занят Grafana из devops-course)
```

Локальный `postgres` уже занимает порт 5432, поэтому контейнер пробрасывает БД на хост **5434**.

## pgAdmin 4 и ER-диаграмма

1. Подключиться к `localhost:5434`, база `pet_platform`, пользователь `postgres`.
2. Правой кнопкой по базе → **ERD Tool** → «Generate ERD from database».
3. pgAdmin строит связи по FOREIGN KEY; все FK объявлены в `server/src/db/migrations/001_init.sql`.
4. Сохранить диаграмму (Save As) или скачать изображение (Download image).

Опционально контейнеры профиля `tools`: `npm run db:tools` поднимает pgAdmin (`http://localhost:5051`, логин `admin@example.com` / `admin`) и Mailpit (`http://localhost:8025`, SMTP `localhost:1025`). В pgAdmin добавить сервер: Host `db`, Port `5432`, пользователь `postgres`, пароль `postgres`; либо подключиться локальным pgAdmin к `localhost:5434`. Письма подтверждения и восстановления ловятся в Mailpit; если SMTP недоступен, ссылка сохраняется в `server/dev-emails/`.

## API

Базовый путь: `/api/v1` (версионирование с первого дня).

- `GET /health` — проверка API и БД
- `POST /api/v1/auth/register` → письмо с ссылкой подтверждения (в dev — каталог `server/dev-emails/`)
- `GET /api/v1/auth/verify-email?token=...`
- `POST /api/v1/auth/login`, `/refresh`, `/logout`, `/forgot-password`, `/reset-password`
- `GET /api/v1/auth/me`, `PATCH /api/v1/auth/me`
- `GET|POST /api/v1/pets`, `GET|PATCH|DELETE /api/v1/pets/:id`
- `POST /api/v1/pets/:id/photos`, `/documents`, `/publish`, `/comments`
- `GET /api/v1/catalog?q=&species=&breedId=&sex=&regionId=&ageFrom=&ageTo=&page=&limit=`
- `GET /api/v1/catalog/:id` — публичная анкета
- `POST /api/v1/files/upload` (multipart: `kind=photo|document`, `file=...`)
- `GET /api/v1/moderation/queue`, `PATCH /api/v1/moderation/listings/:id`, `PATCH /api/v1/moderation/pets/:id/verification`
- `POST /api/v1/complaints`, `GET /api/v1/complaints` (администратор), `PATCH /api/v1/complaints/:id` (решение администратора)
- `GET|POST /api/v1/dialogs`, `GET|POST /api/v1/dialogs/:id/messages`, `PATCH /api/v1/dialogs/:id/read`
- `GET /api/v1/notifications`, `PATCH /api/v1/notifications/:id/read`, `PATCH /api/v1/notifications/read-all`
- `GET /api/v1/dictionaries` (публично); `GET|POST|PATCH|DELETE /api/v1/admin/dictionaries/:type` (админ)
- `GET /api/v1/admin/users`, `GET /api/v1/admin/audit`; `PATCH /api/v1/moderation/users/:id/block|unblock`

## Тесты

```powershell
npm test
npm run lint
```

## Скиллы, применённые на этапе 1

`domain-modeling` и `codebase-design` — глубокие модули `auth.service` / `pets.service` / `catalog.service` с узким публичным интерфейсом; `api-design-principles` — resource-oriented маршруты, `/api/v1`, пагинация, единый формат ошибок; `supabase-postgres-best-practices` — FK-индексы, составные и частичные индексы под каталог; `security-best-practices` — хеширование паролей, хеши токенов, RBAC на сервере, helmet/rate-limit; `tdd` — тесты через HTTP-интерфейс (seam) после согласования точек тестирования.
