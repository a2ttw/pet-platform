-- Отдельная модерация фотографий.
ALTER TABLE photos
  ADD COLUMN IF NOT EXISTS status varchar(20) NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'CONFIRMED', 'REJECTED'));

-- Существующие демо-фото уже проверены администратором.
UPDATE photos SET status = 'CONFIRMED' WHERE status = 'PENDING';

CREATE INDEX IF NOT EXISTS idx_photos_pending ON photos (pet_id) WHERE status <> 'CONFIRMED';
