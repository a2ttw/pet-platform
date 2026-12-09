# Схема базы данных

Источник: `лаб3/схемы доработка 03.12 ФИНАЛЬНЫЕ/drawio/IDEF1X_Physical.drawio` (23 сущности). Миграция: `server/src/db/migrations/001_init.sql`. Расхождения с ТЗ: `../ОТКЛОНЕНИЯ.md`.

## Группы таблиц

| Подсистема | Таблицы |
|---|---|
| Справочники | `role`, `region`, `species`, `breed`, `doctype` |
| Пользователи и безопасность | `user`, `blacklist`, `session`, `token`, `notification` |
| Аудит | `useraction`, `audit` |
| Питомцы и файлы | `pet`, `verification`, `file`, `photos`, `vetdoc` |
| Каталог | `listing` |
| Взаимодействие | `comment`, `dialog`, `participant`, `message`, `complaint` |

## Ключевые связи (для ERD в pgAdmin)

- `role 1 → N user`, `region 1 → N user` и `region 1 → N pet`
- `species 1 → N breed → 1 pet`
- `user 1 → N pet 1 → 1 verification` (1:1 через `pet.verification_id UNIQUE`)
- `pet 1 → 1 listing` (1:1 через `listing.pet_id UNIQUE`)
- `pet 1 → N photos → 1 file`; `pet 1 → N vetdoc → 1 file` и `doctype 1 → N vetdoc`
- `listing 1 → N comment`, `user 1 → N comment`
- `dialog 1 → N participant N ↔ 1 user`, `dialog 1 → N message`, `user 1 → N message`
- `user 1 → N complaint` (жалобщик иResolveр), `user 1 → N notification`, `user 1 → N audit`

## ERD в pgAdmin 4

Подключение: `localhost:5434`, `pet_platform`, `postgres`. Далее: база → правый клик → **ERD Tool** → «Generate ERD from database». Связи строятся по FOREIGN KEY. Диаграмму можно сохранить и экспортировать в PNG/SVG.

## Индексы

Все FK проиндексированы (иначе медленные JOIN и `ON DELETE CASCADE`). Каталог использует составные индексы `pet(breed_id, region_id)`, `pet(region_id, sex)` и частичные:

```sql
CREATE INDEX idx_listing_published ON listing (published_at DESC, id DESC) WHERE status = 'PUBLISHED';
CREATE INDEX idx_listing_pending ON listing (created_at) WHERE status IN ('PENDING', 'DRAFT');
CREATE INDEX idx_token_unused ON token (user_id, expires_at) WHERE used_at IS NULL;
```
