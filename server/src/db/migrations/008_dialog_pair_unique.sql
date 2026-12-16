-- Один диалог на пару пользователей: инициатор не должен создавать дубликаты.
ALTER TABLE dialog
  ADD COLUMN IF NOT EXISTS user_low uuid,
  ADD COLUMN IF NOT EXISTS user_high uuid;

UPDATE dialog d
   SET user_low = LEAST(p1.user_id, p2.user_id),
       user_high = GREATEST(p1.user_id, p2.user_id)
  FROM participant p1, participant p2
 WHERE p1.dialog_id = d.id AND p2.dialog_id = d.id AND p1.user_id < p2.user_id;

-- Оставшиеся диалоги без пары не соответствуют новому правилу — удаляем.
DELETE FROM dialog WHERE user_low IS NULL OR user_high IS NULL;

-- Слияние исторических дублей: сообщения переносим в самый старый диалог пары.
WITH ranked AS (
  SELECT id,
         first_value(id) OVER (PARTITION BY user_low, user_high ORDER BY created_at, id) AS canonical,
         row_number() OVER (PARTITION BY user_low, user_high ORDER BY created_at, id) AS rn
    FROM dialog
)
UPDATE message m
   SET dialog_id = r.canonical
  FROM ranked r
 WHERE m.dialog_id = r.id AND r.rn > 1;

WITH ranked AS (
  SELECT id, row_number() OVER (PARTITION BY user_low, user_high ORDER BY created_at, id) AS rn
    FROM dialog
)
DELETE FROM dialog d USING ranked r WHERE d.id = r.id AND r.rn > 1;

UPDATE dialog d
   SET last_message_at = (SELECT max(sent_at) FROM message m WHERE m.dialog_id = d.id);

ALTER TABLE dialog ALTER COLUMN user_low SET NOT NULL;
ALTER TABLE dialog ALTER COLUMN user_high SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS dialog_pair_uq ON dialog (user_low, user_high);
