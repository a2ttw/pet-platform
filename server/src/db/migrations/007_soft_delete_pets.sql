-- Мягкое удаление карточек: данные остаются в базе для органов и аудита,
-- но скрываются из каталога, кабинета и очереди модерации.
ALTER TABLE pet ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
CREATE INDEX IF NOT EXISTS idx_pet_deleted_at ON pet (deleted_at) WHERE deleted_at IS NOT NULL;
