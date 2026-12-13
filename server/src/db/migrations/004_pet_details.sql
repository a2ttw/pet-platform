-- Необязательные сведения о питомце: ветеринарные и племенные.
-- Все поля nullable; обязательными остаются name, breed_id и sex.
ALTER TABLE pet
  ADD COLUMN IF NOT EXISTS microchip_number varchar(50),
  ADD COLUMN IF NOT EXISTS pedigree_number varchar(100),
  ADD COLUMN IF NOT EXISTS title varchar(120),
  ADD COLUMN IF NOT EXISTS awards text,
  ADD COLUMN IF NOT EXISTS health_notes text,
  ADD COLUMN IF NOT EXISTS temperament varchar(100),
  ADD COLUMN IF NOT EXISTS breeding_status varchar(30) DEFAULT 'NONE'
    CHECK (breeding_status IN ('NONE', 'FOR_BREEDING', 'NOT_FOR_BREEDING')),
  ADD COLUMN IF NOT EXISTS birth_place varchar(120),
  ADD COLUMN IF NOT EXISTS breeder_name varchar(120);

CREATE INDEX IF NOT EXISTS idx_pet_microchip ON pet (microchip_number) WHERE microchip_number IS NOT NULL;
