-- Питомец: физическая модель PostgreSQL по IDEF1X_Physical.drawio (03.12), 23 сущности.
-- Расхождения с ТЗ и принятые решения см. ../../../../ОТКЛОНЕНИЯ.md

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Общая функция для updated_at
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. Справочники и роли
CREATE TABLE role (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        varchar(40) NOT NULL UNIQUE CHECK (name IN ('USER', 'MODERATOR', 'ADMIN')),
  description text
);

CREATE TABLE region (
  id   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(120) NOT NULL UNIQUE
);

CREATE TABLE species (
  id   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(120) NOT NULL UNIQUE
);

CREATE TABLE breed (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  species_id uuid NOT NULL REFERENCES species(id) ON DELETE CASCADE,
  name       varchar(120) NOT NULL,
  CONSTRAINT breed_species_name_uq UNIQUE (species_id, name)
);

CREATE TABLE doctype (
  id   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(120) NOT NULL UNIQUE
);

-- 2. Пользователи и безопасность
CREATE TABLE "user" (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email              varchar(255) NOT NULL UNIQUE,
  role_id            uuid NOT NULL REFERENCES role(id) ON DELETE RESTRICT,
  region_id          uuid REFERENCES region(id) ON DELETE SET NULL,
  password_hash      varchar(255) NOT NULL,
  name               varchar(120) NOT NULL,
  phone              varchar(30),
  about              text,
  status             varchar(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'BLOCKED', 'DELETED')),
  email_confirmed_at timestamptz,
  consent_pd_at      timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER user_updated_at BEFORE UPDATE ON "user" FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE blacklist (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  admin_id    uuid REFERENCES "user"(id) ON DELETE SET NULL,
  reason      text NOT NULL,
  blocked_at  timestamptz NOT NULL DEFAULT now(),
  unblocked_at timestamptz
);

CREATE TABLE session (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  token_hash varchar(255) NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  ip_address inet,
  user_agent text
);

CREATE TABLE token (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  token_hash varchar(255) NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at    timestamptz
);

CREATE TABLE notification (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  type       varchar(20) NOT NULL CHECK (type IN ('MESSAGE', 'COMMENT', 'COMPLAINT', 'COMPLAINT_RESOLVED', 'MODERATION', 'SYSTEM')),
  title      varchar(200) NOT NULL,
  text       text NOT NULL,
  link       varchar(500),
  is_read    boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE useraction (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  role_id     uuid NOT NULL REFERENCES role(id) ON DELETE RESTRICT,
  target_type varchar(30) NOT NULL,
  target_id   uuid,
  action      varchar(40) NOT NULL,
  allowed     boolean NOT NULL,
  reason      text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  action      varchar(50) NOT NULL,
  entity_type varchar(50) NOT NULL,
  entity_id   uuid,
  details     jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- 3. Питомцы, файлы и верификация
CREATE TABLE verification (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_status      varchar(20) NOT NULL DEFAULT 'PENDING' CHECK (document_status IN ('PENDING', 'CONFIRMED', 'REJECTED')),
  photo_status         varchar(20) NOT NULL DEFAULT 'PENDING' CHECK (photo_status IN ('PENDING', 'CONFIRMED', 'REJECTED')),
  moderation_status    varchar(20) NOT NULL DEFAULT 'PENDING' CHECK (moderation_status IN ('PENDING', 'CONFIRMED', 'REJECTED')),
  comment_status       varchar(20) NOT NULL DEFAULT 'PENDING' CHECK (comment_status IN ('PENDING', 'CONFIRMED', 'REJECTED')),
  vaccination_status   varchar(20) NOT NULL DEFAULT 'PENDING' CHECK (vaccination_status IN ('PENDING', 'CONFIRMED', 'REJECTED')),
  sterilization_status varchar(20) NOT NULL DEFAULT 'PENDING' CHECK (sterilization_status IN ('PENDING', 'CONFIRMED', 'REJECTED')),
  training_status      varchar(20) NOT NULL DEFAULT 'PENDING' CHECK (training_status IN ('PENDING', 'CONFIRMED', 'REJECTED')),
  checked_by           uuid REFERENCES "user"(id) ON DELETE SET NULL,
  checked_at           timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER verification_updated_at BEFORE UPDATE ON verification FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE pet (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id       uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  breed_id       uuid NOT NULL REFERENCES breed(id) ON DELETE RESTRICT,
  region_id      uuid REFERENCES region(id) ON DELETE SET NULL,
  verification_id uuid UNIQUE REFERENCES verification(id) ON DELETE SET NULL,
  name           varchar(120) NOT NULL,
  sex            varchar(10) NOT NULL CHECK (sex IN ('MALE', 'FEMALE', 'UNKNOWN')),
  birth_date     date,
  weight_kg      numeric(5,2) CHECK (weight_kg IS NULL OR weight_kg > 0),
  size_category  varchar(20) CHECK (size_category IN ('SMALL', 'MEDIUM', 'LARGE')),
  height_cm      integer CHECK (height_cm IS NULL OR height_cm > 0),
  body_length_cm integer CHECK (body_length_cm IS NULL OR body_length_cm > 0),
  coat_type      varchar(40),
  color          varchar(60),
  is_vaccinated  boolean NOT NULL DEFAULT false,
  is_sterilized  boolean NOT NULL DEFAULT false,
  is_trained     boolean NOT NULL DEFAULT false,
  description    text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER pet_updated_at BEFORE UPDATE ON pet FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE file (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  storage_path varchar(500) NOT NULL UNIQUE,
  uploaded_by  uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  original_name varchar(255) NOT NULL,
  mime_type    varchar(100) NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'application/pdf')),
  size_bytes   bigint NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 26214400),
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE photos (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pet_id     uuid NOT NULL REFERENCES pet(id) ON DELETE CASCADE,
  file_id    uuid NOT NULL UNIQUE REFERENCES file(id) ON DELETE CASCADE,
  sort_order integer NOT NULL,
  is_main    boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT photos_pet_order_uq UNIQUE (pet_id, sort_order)
);

CREATE TABLE vetdoc (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pet_id      uuid NOT NULL REFERENCES pet(id) ON DELETE CASCADE,
  file_id     uuid NOT NULL UNIQUE REFERENCES file(id) ON DELETE CASCADE,
  doc_type_id uuid NOT NULL REFERENCES doctype(id) ON DELETE RESTRICT,
  doc_number  varchar(100) NOT NULL,
  issued_at   date,
  organization varchar(255),
  status      varchar(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'CONFIRMED', 'REJECTED')),
  comment     text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE listing (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pet_id          uuid NOT NULL UNIQUE REFERENCES pet(id) ON DELETE CASCADE,
  moderated_by    uuid REFERENCES "user"(id) ON DELETE SET NULL,
  title           varchar(200) NOT NULL,
  description     text,
  status          varchar(20) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PENDING', 'PUBLISHED', 'REJECTED', 'ARCHIVED')),
  published_at    timestamptz,
  moderated_at    timestamptz,
  rejection_reason text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER listing_updated_at BEFORE UPDATE ON listing FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE comment (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES listing(id) ON DELETE CASCADE,
  author_id  uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  text       text NOT NULL,
  status     varchar(20) NOT NULL DEFAULT 'VISIBLE' CHECK (status IN ('PENDING', 'VISIBLE', 'HIDDEN')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE dialog (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  initiator_id   uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  created_at     timestamptz NOT NULL DEFAULT now(),
  last_message_at timestamptz
);

CREATE TABLE participant (
  dialog_id   uuid NOT NULL REFERENCES dialog(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  joined_at   timestamptz NOT NULL DEFAULT now(),
  last_read_at timestamptz,
  PRIMARY KEY (dialog_id, user_id)
);

CREATE TABLE message (
  id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dialog_id uuid NOT NULL REFERENCES dialog(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  text     text NOT NULL,
  sent_at  timestamptz NOT NULL DEFAULT now(),
  read_at  timestamptz
);

CREATE TABLE complaint (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complainant_id uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  resolved_by    uuid REFERENCES "user"(id) ON DELETE SET NULL,
  reason         varchar(200) NOT NULL CHECK (reason IN (
    'INACCURATE_DATA', 'FAKE_DOCUMENT', 'PHOTO_MISMATCH', 'OFFENSIVE_CONTENT', 'SPAM', 'OTHER'
  )),
  target_type    varchar(30) NOT NULL CHECK (target_type IN ('LISTING', 'COMMENT', 'USER')),
  target_id      uuid NOT NULL,
  text           text NOT NULL,
  status         varchar(20) NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW', 'IN_REVIEW', 'RESOLVED', 'REJECTED')),
  created_at     timestamptz NOT NULL DEFAULT now(),
  resolved_at    timestamptz,
  resolution     text
);

-- 4. Индексы: FK (ускоряют JOIN и ON DELETE CASCADE) + составные/частичные под каталог
-- PostgreSQL не индексирует FK автоматически — индексируем все внешние ключи.
CREATE INDEX idx_user_role ON "user" (role_id);
CREATE INDEX idx_user_region ON "user" (region_id);
CREATE INDEX idx_blacklist_user ON blacklist (user_id);
CREATE INDEX idx_blacklist_admin ON blacklist (admin_id);
CREATE INDEX idx_session_user ON session (user_id);
CREATE INDEX idx_token_user ON token (user_id);
CREATE INDEX idx_notification_user ON notification (user_id);
CREATE INDEX idx_useraction_user ON useraction (user_id);
CREATE INDEX idx_useraction_role ON useraction (role_id);
CREATE INDEX idx_audit_user ON audit (user_id);
CREATE INDEX idx_verification_checked_by ON verification (checked_by);
CREATE INDEX idx_pet_owner ON pet (owner_id);
CREATE INDEX idx_file_uploaded_by ON file (uploaded_by);
CREATE INDEX idx_listing_moderated_by ON listing (moderated_by);
CREATE INDEX idx_comment_author ON comment (author_id);
CREATE INDEX idx_dialog_initiator ON dialog (initiator_id);
CREATE INDEX idx_message_sender ON message (sender_id);
CREATE INDEX idx_complaint_complainant ON complaint (complainant_id);
CREATE INDEX idx_complaint_resolved_by ON complaint (resolved_by);

-- Составные индексы под фильтры каталога (левый столбец — equality, правый — range)
CREATE INDEX idx_pet_breed_region ON pet (breed_id, region_id);
CREATE INDEX idx_pet_region_sex ON pet (region_id, sex);
CREATE INDEX idx_photos_pet_order ON photos (pet_id, sort_order);
CREATE INDEX idx_vetdoc_pet_status ON vetdoc (pet_id, status);
CREATE INDEX idx_comment_listing_created ON comment (listing_id, created_at DESC);
CREATE INDEX idx_message_dialog_sent ON message (dialog_id, sent_at DESC);
CREATE INDEX idx_audit_created ON audit (created_at DESC);
CREATE INDEX idx_useraction_created ON useraction (created_at DESC);
CREATE INDEX idx_notification_user_read ON notification (user_id, is_read, created_at DESC);
CREATE INDEX idx_complaint_status ON complaint (status, created_at DESC);
CREATE INDEX idx_session_expires ON session (expires_at);
CREATE INDEX idx_token_expires ON token (expires_at);

-- Частичные индексы: каталог работает только с PUBLISHED, очередь модерации — с PENDING/DRAFT
CREATE INDEX idx_listing_published ON listing (published_at DESC, id DESC) WHERE status = 'PUBLISHED';
CREATE INDEX idx_listing_pending ON listing (created_at) WHERE status IN ('PENDING', 'DRAFT');
CREATE INDEX idx_token_unused ON token (user_id, expires_at) WHERE used_at IS NULL;
