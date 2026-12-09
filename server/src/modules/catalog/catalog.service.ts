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
}

export async function searchCatalog(input: CatalogQuery) {
  const where: string[] = ["l.status = 'PUBLISHED'"];
  const params: unknown[] = [];
  const add = (sql: string, value: unknown) => {
    params.push(value);
    where.push(sql.replace('?', `$${params.length}`));
  };

  if (input.species) add('lower(s.name) = lower(?)', input.species);
  if (input.breedId) add('p.breed_id = ?', input.breedId);
  if (input.sex) add('p.sex = ?', input.sex);
  if (input.regionId) add('p.region_id = ?', input.regionId);
  if (input.ageFrom !== undefined) add('extract(year from age(p.birth_date)) >= ?', input.ageFrom);
  if (input.ageTo !== undefined) add('extract(year from age(p.birth_date)) <= ?', input.ageTo);
  if (input.q) {
    const like = `%${input.q}%`;
    params.push(like, like, like);
    where.push(
      `(p.name ILIKE $${params.length - 2} OR p.description ILIKE $${params.length - 1} OR l.title ILIKE $${params.length})`,
    );
  }

  const from = `
      FROM listing l
      JOIN pet p ON p.id = l.pet_id
      JOIN breed b ON b.id = p.breed_id
      JOIN species s ON s.id = b.species_id
      LEFT JOIN region rg ON rg.id = p.region_id
      LEFT JOIN photos ph ON ph.pet_id = p.id AND ph.is_main = true
      LEFT JOIN file f ON f.id = ph.file_id
     WHERE ${where.join(' AND ')}
  `;
  const count = await pool.query<{ total: string }>(`SELECT count(*)::text AS total ${from}`, params);
  const limit = Math.min(input.limit, 50);
  const offset = (input.page - 1) * limit;
  const result = await pool.query(
    `SELECT l.id AS listing_id, l.title, l.published_at, p.id AS pet_id, p.name, p.sex,
            p.birth_date, p.color, p.weight_kg, b.name AS breed, s.name AS species,
            rg.name AS region, f.id AS photo_id
       ${from}
      ORDER BY l.published_at DESC, l.id DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset],
  );
  const total = Number(count.rows[0].total);
  const pages = Math.ceil(total / limit);
  return {
    items: result.rows,
    total,
    page: input.page,
    limit,
    pages,
    hasNext: input.page < pages,
    hasPrev: input.page > 1,
  };
}

export async function getPublicPet(petId: string) {
  const result = await pool.query(
    `SELECT p.id, p.name, p.sex, p.birth_date, p.weight_kg, p.color, p.description,
            b.name AS breed, s.name AS species, rg.name AS region,
            l.title, l.published_at,
            v.document_status, v.photo_status, v.moderation_status, v.checked_at
       FROM pet p
       JOIN listing l ON l.pet_id = p.id AND l.status = 'PUBLISHED'
       JOIN breed b ON b.id = p.breed_id
       JOIN species s ON s.id = b.species_id
       LEFT JOIN region rg ON rg.id = p.region_id
       LEFT JOIN verification v ON v.id = p.verification_id
      WHERE p.id = $1`,
    [petId],
  );
  if (!result.rowCount) return null;
  const petIdValue = result.rows[0].id;
  const [photos, documents] = await Promise.all([
    pool.query(
      `SELECT f.id, f.original_name, f.mime_type FROM photos ph JOIN file f ON f.id = ph.file_id
        WHERE ph.pet_id = $1 ORDER BY ph.sort_order`,
      [petIdValue],
    ),
    pool.query(
      `SELECT d.doc_number, d.issued_at, d.organization, d.status, t.name AS doc_type, f.id AS file_id
         FROM vetdoc d JOIN doctype t ON t.id = d.doc_type_id JOIN file f ON f.id = d.file_id
        WHERE d.pet_id = $1 AND d.status = 'CONFIRMED'`,
      [petIdValue],
    ),
  ]);
  return { ...result.rows[0], photos: photos.rows, documents: documents.rows };
}
