import { pool } from '../../db/pool';

export interface CatalogQuery {
  species?: string;
  breedId?: string;
  sex?: string;
  regionId?: string;
  ageFrom?: number;
  ageTo?: number;
  q?: string;
  page: number;
  limit: number;
  cursorAt?: string;
  cursorId?: string;
}

const escapeLike = (value: string): string => value.replace(/[\\%_]/g, '\\$&');

export async function searchCatalog(input: CatalogQuery) {
  const where: string[] = ["l.status = 'PUBLISHED'", 'p.deleted_at IS NULL'];
  const params: unknown[] = [];
  const add = (sql: string, value: unknown) => {
    params.push(value);
    where.push(sql.replace('?', `$${params.length}`));
  };

  if (input.species) add('lower(s.name) = lower(?)', input.species);
  if (input.breedId) add('p.breed_id = ?', input.breedId);
  if (input.sex) add('p.sex = ?', input.sex);
  if (input.regionId) add('p.region_id = ?', input.regionId);
  // Возрастной фильтр через range-предикат по birth_date: индекс работает, NULL не попадает.
  if (input.ageFrom !== undefined) add('p.birth_date <= (current_date - make_interval(years => ?))::date', input.ageFrom);
  if (input.ageTo !== undefined) {
    add('p.birth_date > (current_date - make_interval(years => ? + 1))::date', input.ageTo);
  }
  if (input.q) {
    const like = `%${escapeLike(input.q)}%`;
    params.push(like, like, like);
    where.push(
      `(p.name ILIKE $${params.length - 2} OR p.description ILIKE $${params.length - 1} OR l.title ILIKE $${params.length})`,
    );
  }
  if (input.cursorAt && input.cursorId) {
    params.push(input.cursorAt, input.cursorId);
    where.push(`(l.published_at, l.id) < ($${params.length - 1}::timestamptz, $${params.length}::uuid)`);
  }

  const from = `
      FROM listing l
      JOIN pet p ON p.id = l.pet_id
      JOIN breed b ON b.id = p.breed_id
      JOIN species s ON s.id = b.species_id
      LEFT JOIN region rg ON rg.id = p.region_id
  `;
  const whereSql = `WHERE ${where.join(' AND ')}`;
  // count без photos/file: иначе несколько главных фото завышали total.
  const count = await pool.query<{ total: string }>(
    `SELECT count(DISTINCT l.id)::text AS total ${from} ${whereSql}`,
    params,
  );

  const limit = Math.min(input.limit, 50);
  const offset = !input.cursorAt ? (input.page - 1) * limit : 0;
  const result = await pool.query(
    `SELECT l.id AS listing_id, l.title, l.published_at, p.id AS pet_id, p.name, p.sex,
            p.birth_date, p.color, p.weight_kg, b.name AS breed, s.name AS species,
            rg.name AS region, f.id AS photo_id
       ${from}
       LEFT JOIN LATERAL (
         SELECT file.id FROM photos ph JOIN file ON file.id = ph.file_id
          WHERE ph.pet_id = p.id AND ph.is_main = true AND ph.status = 'CONFIRMED'
          ORDER BY ph.sort_order LIMIT 1
       ) f ON true
       ${whereSql}
      ORDER BY l.published_at DESC, l.id DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit + 1, offset],
  );

  const total = Number(count.rows[0].total);
  const hasMore = result.rows.length > limit;
  const items = hasMore ? result.rows.slice(0, limit) : result.rows;
  const pages = Math.ceil(total / limit);
  const last = items[items.length - 1] as { published_at?: string; listing_id?: string } | undefined;
  return {
    items,
    total,
    page: input.page,
    limit,
    pages,
    hasNext: input.cursorAt ? hasMore : input.page < pages,
    hasPrev: !input.cursorAt && input.page > 1,
    nextCursor: hasMore && last ? { publishedAt: last.published_at, id: last.listing_id } : null,
  };
}

export async function getPublicPet(petId: string) {
  const result = await pool.query(
    `SELECT p.id, p.owner_id, p.name, p.sex, p.birth_date, p.weight_kg, p.color, p.description,
            p.microchip_number, p.pedigree_number, p.title, p.awards, p.health_notes,
            p.temperament, p.breeding_status, p.birth_place, p.breeder_name,
            p.is_vaccinated, p.is_sterilized, p.is_trained,
            b.name AS breed, s.name AS species, rg.name AS region,
            l.id AS listing_id, l.title AS listing_title, l.published_at,
            EXISTS (SELECT 1 FROM photos ph WHERE ph.pet_id = p.id) AS has_photo,
            EXISTS (SELECT 1 FROM vetdoc d WHERE d.pet_id = p.id) AS has_documents,
            v.document_status, v.photo_status, v.moderation_status, v.checked_at
       FROM pet p
       JOIN listing l ON l.pet_id = p.id AND l.status = 'PUBLISHED'
       JOIN breed b ON b.id = p.breed_id
       JOIN species s ON s.id = b.species_id
       LEFT JOIN region rg ON rg.id = p.region_id
       LEFT JOIN verification v ON v.id = p.verification_id
      WHERE p.id = $1 AND p.deleted_at IS NULL`,
    [petId],
  );
  if (!result.rowCount) return null;
  const id = result.rows[0].id;
  const [photos, documents, comments] = await Promise.all([
    pool.query(
      `SELECT f.id, f.original_name, f.mime_type FROM photos ph JOIN file f ON f.id = ph.file_id
        WHERE ph.pet_id = $1 AND ph.status = 'CONFIRMED' ORDER BY ph.sort_order`,
      [id],
    ),
    pool.query(
      `SELECT d.doc_number, d.issued_at, d.organization, d.status, t.name AS doc_type, f.id AS file_id
         FROM vetdoc d JOIN doctype t ON t.id = d.doc_type_id JOIN file f ON f.id = d.file_id
        WHERE d.pet_id = $1 AND d.status = 'CONFIRMED'`,
      [id],
    ),
    pool.query(
      `SELECT c.id, c.text, c.created_at, u.name AS author
         FROM comment c JOIN "user" u ON u.id = c.author_id
        WHERE c.listing_id = (SELECT id FROM listing WHERE pet_id = $1) AND c.status = 'VISIBLE'
        ORDER BY c.created_at DESC LIMIT 50`,
      [id],
    ),
  ]);
  return {
    ...result.rows[0],
    photos: photos.rows,
    documents: documents.rows,
    comments: comments.rows,
  };
}
