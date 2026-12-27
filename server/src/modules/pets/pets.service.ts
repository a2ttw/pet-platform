import { badRequest, forbidden, notFound } from '../../common/errors';
import { pool } from '../../db/pool';

export interface PetInput {
  name: string;
  breedId: string;
  regionId?: string;
  sex: 'MALE' | 'FEMALE' | 'UNKNOWN';
  birthDate?: string;
  weightKg?: number;
  sizeCategory?: 'SMALL' | 'MEDIUM' | 'LARGE';
  heightCm?: number;
  bodyLengthCm?: number;
  coatType?: string;
  color?: string;
  isVaccinated?: boolean;
  isSterilized?: boolean;
  isTrained?: boolean;
  description?: string;
  microchipNumber?: string;
  pedigreeNumber?: string;
  title?: string;
  awards?: string;
  healthNotes?: string;
  temperament?: string;
  breedingStatus?: 'NONE' | 'FOR_BREEDING' | 'NOT_FOR_BREEDING';
  birthPlace?: string;
  breederName?: string;
}

const PET_SELECT = `
  SELECT p.id, p.breed_id, p.region_id, p.name, p.sex, p.birth_date, p.weight_kg, p.size_category, p.height_cm,
         p.body_length_cm, p.coat_type, p.color, p.is_vaccinated, p.is_sterilized,
         p.is_trained, p.description, p.microchip_number, p.pedigree_number, p.title,
         p.awards, p.health_notes, p.temperament, p.breeding_status, p.birth_place,
         p.breeder_name, p.created_at, p.updated_at,
         b.name AS breed, s.name AS species, rg.name AS region,
         v.document_status, v.photo_status, v.moderation_status,
         v.vaccination_status, v.sterilization_status, v.training_status,
         v.checked_by, v.checked_at,
         l.id AS listing_id, l.status AS listing_status, l.published_at, l.rejection_reason,
          EXISTS (SELECT 1 FROM photos ph WHERE ph.pet_id = p.id) AS has_photo,
          EXISTS (SELECT 1 FROM vetdoc d WHERE d.pet_id = p.id) AS has_documents,
         (SELECT f.id FROM photos ph JOIN file f ON f.id = ph.file_id
           WHERE ph.pet_id = p.id AND ph.is_main = true
           ORDER BY ph.sort_order LIMIT 1) AS photo_id,
         (SELECT json_agg(json_build_object('id', ph.id, 'fileId', f.id,
                                            'main', ph.is_main, 'sort', ph.sort_order,
                                            'status', ph.status) ORDER BY ph.sort_order)
            FROM photos ph JOIN file f ON f.id = ph.file_id WHERE ph.pet_id = p.id) AS photos,
         (SELECT json_agg(json_build_object('id', d.id, 'type', t.name, 'number', d.doc_number,
                                            'fileId', f.id, 'status', d.status) ORDER BY d.created_at)
            FROM vetdoc d JOIN doctype t ON t.id = d.doc_type_id JOIN file f ON f.id = d.file_id
           WHERE d.pet_id = p.id) AS documents
    FROM pet p
    JOIN breed b ON b.id = p.breed_id
    JOIN species s ON s.id = b.species_id
    LEFT JOIN region rg ON rg.id = p.region_id
    LEFT JOIN verification v ON v.id = p.verification_id
    LEFT JOIN listing l ON l.pet_id = p.id
`;

export async function listPets(userId: string, _isAdmin: boolean, page = 1, limit = 20) {
  const safeLimit = Math.min(limit, 50);
  // Личный кабинет всегда показывает только питомцы текущего пользователя,
  // даже если он администратор. Все анкеты.admin видит в очереди модерации.
  const result = await pool.query(
    `${PET_SELECT} WHERE p.owner_id = $1 AND p.deleted_at IS NULL
      ORDER BY p.created_at DESC LIMIT $2 OFFSET $3`,
    [userId, safeLimit, (page - 1) * safeLimit],
  );
  return result.rows;
}

export async function createPet(userId: string, input: PetInput) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const verification = await client.query<{ id: string }>('INSERT INTO verification DEFAULT VALUES RETURNING id');
    const created = await client.query<{ id: string }>(
      `INSERT INTO pet (
        owner_id, breed_id, region_id, verification_id, name, sex, birth_date, weight_kg,
        size_category, height_cm, body_length_cm, coat_type, color, is_vaccinated,
        is_sterilized, is_trained, description, microchip_number, pedigree_number, title,
        awards, health_notes, temperament, breeding_status, birth_place, breeder_name
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,
                $18,$19,$20,$21,$22,$23,$24,$25,$26) RETURNING id`,
      [
        userId, input.breedId, input.regionId || null, verification.rows[0].id, input.name, input.sex,
        input.birthDate || null, input.weightKg ?? null, input.sizeCategory || null,
        input.heightCm ?? null, input.bodyLengthCm ?? null, input.coatType || null,
        input.color || null, input.isVaccinated ?? false, input.isSterilized ?? false,
        input.isTrained ?? false, input.description || null,
        input.microchipNumber || null, input.pedigreeNumber || null, input.title || null,
        input.awards || null, input.healthNotes || null, input.temperament || null,
        input.breedingStatus || 'NONE', input.birthPlace || null, input.breederName || null,
      ],
    );
    await client.query('COMMIT');
    return getPet(created.rows[0].id, userId, false);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function getPet(id: string, _userId: string, _isAdmin: boolean) {
  const result = await pool.query(`${PET_SELECT} WHERE p.id = $1 AND p.deleted_at IS NULL`, [id]);
  const pet = result.rows[0];
  if (!pet) throw notFound('Карточка питомца не найдена');
  return pet;
}

export async function assertOwner(id: string, userId: string, isAdmin: boolean): Promise<void> {
  const result = await pool.query<{ owner_id: string }>('SELECT owner_id FROM pet WHERE id = $1', [id]);
  if (!result.rowCount) throw notFound('Карточка питомца не найдена');
  if (!isAdmin && result.rows[0].owner_id !== userId) throw forbidden();
}

export async function updatePet(id: string, userId: string, isAdmin: boolean, input: Partial<PetInput>) {
  const fields: string[] = [];
  const values: unknown[] = [];
  const map: Record<keyof PetInput, string> = {
    name: 'name', breedId: 'breed_id', regionId: 'region_id', sex: 'sex', birthDate: 'birth_date',
    weightKg: 'weight_kg', sizeCategory: 'size_category', heightCm: 'height_cm',
    bodyLengthCm: 'body_length_cm', coatType: 'coat_type', color: 'color',
    isVaccinated: 'is_vaccinated', isSterilized: 'is_sterilized', isTrained: 'is_trained',
    description: 'description', microchipNumber: 'microchip_number', pedigreeNumber: 'pedigree_number',
    title: 'title', awards: 'awards', healthNotes: 'health_notes', temperament: 'temperament',
    breedingStatus: 'breeding_status', birthPlace: 'birth_place', breederName: 'breeder_name',
  };
  for (const [key, column] of Object.entries(map)) {
    const value = input[key as keyof PetInput];
    if (value !== undefined) {
      values.push(value);
      fields.push(`${column} = $${values.length}`);
    }
  }
  if (!fields.length) throw badRequest('Нет полей для обновления');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    values.push(id);
    await client.query(`UPDATE pet SET ${fields.join(', ')} WHERE id = $${values.length}`, values);

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  await returnToModeration(id, userId, 'Изменение карточки — повторная модерация');
  return getPet(id, userId, isAdmin);
}

/**
 * Любое изменение карточки, фото или документа возвращает анкету на модерацию:
 * нельзя подменить уже проверенные данные и остаться опубликованным.
 */
export async function returnToModeration(petId: string, userId: string, reason: string): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const listing = await client.query<{ id: string }>(
      `SELECT id FROM listing WHERE pet_id = $1 AND status <> 'REJECTED'`,
      [petId],
    );
    if (listing.rowCount) {
      await client.query(
        `UPDATE listing
            SET status = 'PENDING', title = (SELECT name FROM pet WHERE id = $1),
                description = (SELECT description FROM pet WHERE id = $1),
                rejection_reason = NULL, published_at = NULL, updated_at = now()
          WHERE id = $2`,
        [petId, listing.rows[0].id],
      );
      await client.query(
        `UPDATE verification
            SET photo_status = 'PENDING', document_status = 'PENDING', moderation_status = 'PENDING',
                vaccination_status = 'PENDING', sterilization_status = 'PENDING', training_status = 'PENDING'
          WHERE id = (SELECT verification_id FROM pet WHERE id = $1)`,
        [petId],
      );
      await client.query(
        `INSERT INTO audit (user_id, action, entity_type, entity_id, details)
         VALUES ($1, 'PET_UPDATED', 'PET', $2, $3::jsonb)`,
        [userId, petId, JSON.stringify({ reason })],
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function deletePet(id: string, userId: string, isAdmin: boolean): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const deleted = await client.query<{ id: string }>(
      `UPDATE pet SET deleted_at = now()
        WHERE id = $1 AND deleted_at IS NULL ${isAdmin ? '' : 'AND owner_id = $2'} RETURNING id`,
      isAdmin ? [id] : [id, userId],
    );
    if (!deleted.rowCount) throw notFound('Карточка питомца не найдена');
    await client.query(`UPDATE listing SET status = 'ARCHIVED', updated_at = now() WHERE pet_id = $1`, [id]);
    await client.query(
      `INSERT INTO audit (user_id, action, entity_type, entity_id, details)
       VALUES ($1, 'PET_DELETED', 'PET', $2, $3::jsonb)`,
      [userId, id, JSON.stringify({ softDelete: true })],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function getPetDetails(id: string, userId: string, isAdmin: boolean, commentLimit = 50) {
  // Проверка владельца в том же запросе: нетoracle существования и лишнего запроса.
  const own = await pool.query(
    `${PET_SELECT} WHERE p.id = $1 AND p.deleted_at IS NULL ${isAdmin ? '' : 'AND p.owner_id = $2'}`,
    isAdmin ? [id] : [id, userId],
  );
  if (!own.rowCount) throw notFound('Карточка питомца не найдена');
  const pet = own.rows[0];
  const [photos, documents, comments] = await Promise.all([
    pool.query(
      `SELECT ph.id, ph.sort_order, ph.is_main, f.id AS file_id, f.original_name, f.mime_type
         FROM photos ph JOIN file f ON f.id = ph.file_id WHERE ph.pet_id = $1 ORDER BY ph.sort_order`,
      [id],
    ),
    pool.query(
      `SELECT d.id, d.doc_number, d.issued_at, d.organization, d.status, d.comment,
              t.name AS doc_type, f.id AS file_id, f.original_name
         FROM vetdoc d JOIN doctype t ON t.id = d.doc_type_id JOIN file f ON f.id = d.file_id
        WHERE d.pet_id = $1 ORDER BY d.created_at DESC`,
      [id],
    ),
    pool.query(
      `SELECT c.id, c.text, c.status, c.created_at, u.name AS author
         FROM comment c JOIN "user" u ON u.id = c.author_id
        WHERE c.listing_id = (SELECT id FROM listing WHERE pet_id = $1)
          AND (c.status = 'VISIBLE' OR $2 = true)
        ORDER BY c.created_at DESC LIMIT $3`,
      [id, isAdmin, commentLimit],
    ),
  ]);
  return { ...pet, photos: photos.rows, documents: documents.rows, comments: comments.rows };
}

const FLAG_COLUMNS = [
  'document_status', 'photo_status', 'moderation_status',
  'vaccination_status', 'sterilization_status', 'training_status',
] as const;

export type VerificationFlags = Partial<Record<(typeof FLAG_COLUMNS)[number], string>>;

export async function setVerification(petId: string, flags: VerificationFlags, adminId: string) {
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const column of FLAG_COLUMNS) {
    const value = flags[column];
    if (value !== undefined) {
      values.push(value);
      sets.push(`${column} = $${values.length}`);
    }
  }
  if (!sets.length) throw badRequest('Не передано ни одного статуса');
  values.push(adminId, petId);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query<{ id: string }>(
      `UPDATE verification SET ${sets.join(', ')}, checked_by = $${values.length - 1}::uuid, checked_at = now()
         FROM pet WHERE pet.verification_id = verification.id AND pet.id = $${values.length}::uuid
       RETURNING verification.id`,
      values,
    );
    if (!result.rowCount) throw notFound();
    await client.query(
      `INSERT INTO audit (user_id, action, entity_type, entity_id, details)
       VALUES ($1, 'VERIFICATION_SET', 'PET', $2, $3::jsonb)`,
      [adminId, petId, JSON.stringify(flags)],
    );
    await client.query(
      `INSERT INTO notification (user_id, type, title, text, link)
       SELECT owner_id, 'MODERATION', 'Статусы питомца обновлены', 'Администратор проверил сведения о питомце', '/pet/' || $1::text
         FROM pet WHERE id = $1::uuid`,
      [petId],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  return getPet(petId, adminId, true);
}

export async function publishPet(petId: string, _userId: string, _isAdmin: boolean): Promise<void> {
  await pool.query(
    `INSERT INTO listing (pet_id, title, description, status)
     SELECT p.id, p.name, p.description, 'PENDING' FROM pet p WHERE p.id = $1
     ON CONFLICT (pet_id) DO UPDATE SET status = 'PENDING', title = EXCLUDED.title,
       description = EXCLUDED.description, rejection_reason = NULL, published_at = NULL, updated_at = now()`,
    [petId],
  );
}

export async function moderateListing(listingId: string, decision: 'PUBLISHED' | 'REJECTED', adminId: string, reason?: string) {
  if (decision === 'REJECTED' && !reason) throw badRequest('Укажите причину отклонения');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const updated = await client.query<{ pet_id: string }>(
      `UPDATE listing SET status = $2, moderated_by = $3, moderated_at = now(),
         published_at = CASE WHEN $2::varchar = 'PUBLISHED' THEN now() ELSE published_at END,
         rejection_reason = $4, updated_at = now()
       WHERE id = $1 AND status IN ('PENDING', 'DRAFT') RETURNING pet_id`,
      [listingId, decision, adminId, reason || null],
    );
    if (!updated.rowCount) throw notFound('Анкета не найдена или уже обработана');
    const petId = updated.rows[0].pet_id;
    if (decision === 'PUBLISHED') {
      // Фото и документы проверяются отдельными действиями в очереди.
      // Для публикации должны быть подтверждены остальные характеристики питомца.
      const flags = await client.query<{ pending: string }>(
        `SELECT count(*)::text AS pending
           FROM verification
          WHERE id = (SELECT verification_id FROM pet WHERE id = $1::uuid)
            AND (vaccination_status <> 'CONFIRMED'
              OR sterilization_status <> 'CONFIRMED'
              OR training_status <> 'CONFIRMED')`,
        [petId],
      );
      if (Number(flags.rows[0].pending)) {
        throw badRequest('Подтвердите все характеристики питомца во вкладке «Достоверность»');
      }
    }
    const owner = await client.query<{ owner_id: string }>('SELECT owner_id FROM pet WHERE id = $1', [petId]);
    await client.query(
      `UPDATE verification SET moderation_status = $2, checked_by = $3, checked_at = now()
         FROM pet WHERE pet.id = $1 AND pet.verification_id = verification.id`,
      [petId, decision === 'PUBLISHED' ? 'CONFIRMED' : 'REJECTED', adminId],
    );
    await client.query(
      `INSERT INTO audit (user_id, action, entity_type, entity_id, details)
       VALUES ($1, 'LISTING_MODERATED', 'LISTING', $2, $3::jsonb)`,
      [adminId, listingId, JSON.stringify({ decision, reason })],
    );
    await client.query(
      `INSERT INTO notification (user_id, type, title, text, link)
       VALUES ($1, 'MODERATION', $2, $3, $4)`,
      [
        owner.rows[0].owner_id,
        decision === 'PUBLISHED' ? 'Анкета опубликована' : 'Анкета отклонена',
        reason || 'Ваша анкета прошла проверку',
        `/pet/${petId}`,
      ],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function moderatePhoto(photoId: string, status: 'CONFIRMED' | 'REJECTED', adminId: string) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const updated = await client.query<{ pet_id: string }>(
      'UPDATE photos SET status = $2 WHERE id = $1 RETURNING pet_id',
      [photoId, status],
    );
    if (!updated.rowCount) throw notFound('Фотография не найдена');
    const petId = updated.rows[0].pet_id;
    const owner = await client.query<{ owner_id: string }>('SELECT owner_id FROM pet WHERE id = $1', [petId]);
    await client.query(
      `UPDATE verification SET photo_status = $2, checked_by = $3::uuid, checked_at = now()
         FROM pet WHERE pet.verification_id = verification.id AND pet.id = $1`,
      [petId, status, adminId],
    );
    await client.query(
      `INSERT INTO audit (user_id, action, entity_type, entity_id, details)
       VALUES ($1, 'PHOTO_MODERATED', 'PHOTO', $2, $3::jsonb)`,
      [adminId, photoId, JSON.stringify({ status })],
    );
    await client.query(
      `INSERT INTO notification (user_id, type, title, text, link)
       VALUES ($1, 'MODERATION', $2, $3, $4)`,
      [
        owner.rows[0].owner_id,
        status === 'CONFIRMED' ? 'Фотография подтверждена' : 'Фотография отклонена',
        status === 'CONFIRMED' ? 'Администратор подтвердил фотографию питомца.' : 'Загрузите более качественную фотографию.',
        `/pet/${petId}`,
      ],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function moderateDocument(docId: string, status: 'CONFIRMED' | 'REJECTED', adminId: string) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const updated = await client.query<{ pet_id: string }>(
      'UPDATE vetdoc SET status = $2 WHERE id = $1 RETURNING pet_id',
      [docId, status],
    );
    if (!updated.rowCount) throw notFound('Ветеринарный документ не найден');
    const petId = updated.rows[0].pet_id;
    const owner = await client.query<{ owner_id: string }>('SELECT owner_id FROM pet WHERE id = $1', [petId]);
    await client.query(
      `UPDATE verification SET document_status = $2, checked_by = $3::uuid, checked_at = now()
         FROM pet WHERE pet.verification_id = verification.id AND pet.id = $1`,
      [petId, status, adminId],
    );
    await client.query(
      `INSERT INTO audit (user_id, action, entity_type, entity_id, details)
       VALUES ($1, 'VETDOC_MODERATED', 'VETDOC', $2, $3::jsonb)`,
      [adminId, docId, JSON.stringify({ status })],
    );
    await client.query(
      `INSERT INTO notification (user_id, type, title, text, link)
       VALUES ($1, 'MODERATION', $2, $3, $4)`,
      [
        owner.rows[0].owner_id,
        status === 'CONFIRMED' ? 'Документ подтверждён' : 'Документ отклонён',
        status === 'CONFIRMED' ? 'Администратор подтвердил ветеринарный документ.' : 'Проверьте данные документа и загрузите новый.',
        `/pet/${petId}`,
      ],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function addComment(listingId: string, authorId: string, text: string) {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO comment (listing_id, author_id, text) VALUES ($1, $2, $3) RETURNING id`,
    [listingId, authorId, text],
  );
  const owner = await pool.query<{ owner_id: string }>(
    `SELECT p.owner_id FROM listing l JOIN pet p ON p.id = l.pet_id WHERE l.id = $1`,
    [listingId],
  );
  if (owner.rowCount && owner.rows[0].owner_id !== authorId) {
    await pool.query(
      `INSERT INTO notification (user_id, type, title, text, link) VALUES ($1, 'COMMENT', 'Новый комментарий', $2, $3)`,
      [owner.rows[0].owner_id, text.slice(0, 120), '/catalog'],
    );
  }
  return { id: result.rows[0].id };
}
