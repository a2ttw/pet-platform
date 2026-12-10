-- Оптимизация и целостность по итогам критического аудита БД.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Email уникален независимо от регистра ( приложение ищет через lower(email)).
CREATE UNIQUE INDEX IF NOT EXISTS user_email_ci_uq ON "user" (lower(email));

-- Одно главное фото на питомца (иначе каталог дублирует анкету).
CREATE UNIQUE INDEX IF NOT EXISTS photos_single_main_uq ON photos (pet_id) WHERE is_main;

-- Избыточный индекс: тот же префикс уже покрыт UNIQUE (pet_id, sort_order).
DROP INDEX IF EXISTS idx_photos_pet_order;

-- Пагинация/сортировка кабинета и админки.
CREATE INDEX IF NOT EXISTS idx_pet_owner_created ON pet (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pet_created ON pet (created_at DESC);

-- Диалоги пользователя и полиморфная цель жалобы.
CREATE INDEX IF NOT EXISTS idx_participant_user ON participant (user_id);
CREATE INDEX IF NOT EXISTS idx_complaint_target ON complaint (target_type, target_id);

-- Один активный бан на пользователя.
CREATE UNIQUE INDEX IF NOT EXISTS blacklist_active_uq ON blacklist (user_id) WHERE unblocked_at IS NULL;

-- Текстовый поиск по каталогу (ILIKE '%q%' начинает использовать индекс).
CREATE INDEX IF NOT EXISTS idx_pet_name_trgm ON pet USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_pet_desc_trgm ON pet USING gin (description gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_listing_title_trgm ON listing USING gin (title gin_trgm_ops);

-- Лимиты коллекций на уровне БД (защита от гонки SELECT count + INSERT).
CREATE OR REPLACE FUNCTION enforce_photos_limit() RETURNS trigger AS $$
DECLARE
  v_count integer;
BEGIN
  SELECT count(*) INTO v_count FROM photos WHERE pet_id = NEW.pet_id;
  IF v_count >= 10 THEN
    RAISE EXCEPTION 'Нельзя добавить более 10 фотографий к питомцу' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION enforce_vetdoc_limit() RETURNS trigger AS $$
DECLARE
  v_count integer;
BEGIN
  SELECT count(*) INTO v_count FROM vetdoc WHERE pet_id = NEW.pet_id;
  IF v_count >= 20 THEN
    RAISE EXCEPTION 'Нельзя добавить более 20 документов к питомцу' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS photos_limit ON photos;
CREATE TRIGGER photos_limit BEFORE INSERT ON photos FOR EACH ROW EXECUTE FUNCTION enforce_photos_limit();
DROP TRIGGER IF EXISTS vetdoc_limit ON vetdoc;
CREATE TRIGGER vetdoc_limit BEFORE INSERT ON vetdoc FOR EACH ROW EXECUTE FUNCTION enforce_vetdoc_limit();
