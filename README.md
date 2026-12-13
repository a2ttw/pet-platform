# Питомец — веб-платформа цифровых карточек животных

Стек строго по ТЗ: React 19 + TypeScript + Webpack (клиент), Node.js + Express + TypeScript (сервер), PostgreSQL 16, Docker Compose, Git. Интерфейс на русском языке, адаптив 320 / 768 / 1440 px, элементы управления ≥ 44 px. Figma, Tailwind и shadcn/ui не используются.

Демо-учётные записи созданы скриптом `npm --prefix server exec tsx scripts/create-demo-users.ts`:

- `demo@example.com` / `Demo12345` — пользователь;
- `admin@example.com` / `Demo12345` — администратор.

## Запуск

```powershell
cd "...\pet-platform"
cp .env.example .env                       # уже создан
& "...\Docker\Docker\resources\bin\docker-compose.exe" --profile tools up -d
npm run db:init                            # миграции + справочники (при первом запуске)
npm run seed:activity                      # демо-контент: 5 анкет с фото, комментарии, диалог, жалоба
npm run seed:notifications                 # 37 уведомлений для демо-пользователя и администратора
npm run dev:server                         # API: http://localhost:4000/api/v1
npm run dev:client                         # сайт: http://localhost:3002
```

| Сервис | Адрес |
|---|---|
| Сайт | http://localhost:3002 |
| API | http://localhost:4000/api/v1 |
| PostgreSQL | localhost:5434 / `pet_platform` / `postgres` / `postgres` |
| pgAdmin 4 | http://localhost:5051 (`admin@example.com` / `admin`) |
| Mailpit | http://localhost:8025, SMTP localhost:1025 |

Порт 3000 занят Grafana из `devops-course`, 5432 — локальным postgres, 5433 — другим Docker-контейнером.

## Проверки и отчёты

```powershell
npm test          # 14 HTTP-тестов: приёмка + сценарии взаимодействия
npm run test:load # 1000 опубликованных анкет, 30 запросов каталога, p95 < 2 c
npm run lint      # ESLint server + client
npm run build     # tsc + webpack
npm run erd       # экспорт фактической схемы + ER PNG/SVG + drawio в ../документы
```

Финальные бумаги лежат **в корневой папке** `../документы`:

- `ER_actual.png` / `ER_actual.svg` / `ER_actual.drawio` — фактическая ER-диаграмма из `pg_catalog`;
- `Руководство_пользователя.docx`, `Руководство_администратора.docx`;
- `Гайд_по_функционалу.docx` — пошаговый гайд со скриншотами из `документы/screenshots/`;
- `ER_диаграмма.docx`, `schema.json`.

Корневые `PLAN.md` и `ОТКЛОНЕНИЯ.md` фиксируют план, приоритет лаб3 над ТЗ и все расхождения.

## API

Базовый путь `/api/v1`, ошибки единого формата, пагинация и курсор каталога.

- `/auth` — register, verify-email, login, refresh, logout, forgot-password, reset-password, me;
- `/pets` — CRUD, фото/документы, публикация, комментарии;
- `/catalog` — поиск, фильтры, пагинация, публичная анкета;
- `/files` — загрузка (MIME/размер) и выдача файлов;
- `/moderation` — очередь, решения, статусы достоверности, блокировка/разблокировка;
- `/complaints` — подача, список, решение администратора;
- `/dialogs` — диалоги, сообщения, прочтение;
- `/notifications` — список и прочтение;
- `/dictionaries` — публичные справочники;
- `/admin` — пользователи, журнал, CRUD справочников (только ADMIN/MODERATOR).

## Реализованные страницы

| Путь | Страница |
|---|---|
| `/` | Главная: вступительная плашка, фильтры и каталог |
| `/catalog` | Каталог питомцев с фильтрами, поиском, пагинацией и поп-апом анкеты |
| `/pet/:id` | Отдельная страница публичной карточки питомца |
| `/auth` | Вход и регистрация в одном экране (`/login`, `/register` тоже ведут сюда) |
| `/reset-password` | Сброс пароля по токену из письма |
| `/cabinet` | Личный кабинет: карточки/таблица, создание и редактирование, фото, документы, публикация |
| `/messages` | Личные сообщения (поддерживает `?dialog=<id>`) |
| `/notifications` | Уведомления |
| `/admin` | Панель администратора: очередь, достоверность, жалобы, пользователи, справочники, журнал |
| `/help` | Полный FAQ |
| любой другой | Страница 404 |

## Этапы

1. **Каркас + БД + API** — 23 таблицы по IDEF1X, индексы/триггеры/транзакции, REST API.
2. **Интерфейс** — дизайн-система на чистом CSS, страницы и переиспользуемые компоненты.
3. **Взаимодействие и модерация** — сообщения, жалобы, уведомления, админка, справочники, загрузка файлов в UI.
4. **Приёмка и документация** — 14 тестов, нагрузочный прогон, ER-диаграмма и DOCX-руководства.

Скиллы: `supabase-postgres-best-practices`, `api-design-principles`, `codebase-design`, `tdd`, `security-best-practices`, `frontend-design`, `web-design-guidelines`, `impeccable`, `docx`, `browser`.
