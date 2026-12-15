import { Router } from 'express';
import { z } from 'zod';
import { COMPLAINT_REASONS, COMPLAINT_REASON_LABELS } from '../../common/constants';
import { badRequest, conflict, HttpError } from '../../common/errors';
import { pool } from '../../db/pool';
import { asyncRoute } from '../../middleware/async';

/** Публичные справочники, используемые в формах и фильтрах. */
export const dictionariesRouter = Router();

dictionariesRouter.get('/', asyncRoute(async (_req, res) => {
  const [species, breeds, regions, docTypes] = await Promise.all([
    pool.query('SELECT id, name FROM species ORDER BY name'),
    pool.query(`SELECT b.id, b.name, b.species_id, s.name AS species FROM breed b JOIN species s ON s.id = b.species_id ORDER BY s.name, b.name`),
    pool.query('SELECT id, name FROM region ORDER BY name'),
    pool.query('SELECT id, name FROM doctype ORDER BY name'),
  ]);
  res.json({
    species: species.rows,
    breeds: breeds.rows,
    regions: regions.rows,
    documentTypes: docTypes.rows,
    complaintReasons: COMPLAINT_REASONS.map((value) => ({ value, label: COMPLAINT_REASON_LABELS[value] })),
  });
}));

// Динамический SQL только из whitelist ниже — пользовательский ввод не попадает в имя таблицы.
const TABLES = {
  species: 'species',
  breeds: 'breed',
  regions: 'region',
  'document-types': 'doctype',
} as const;
type DictType = keyof typeof TABLES;

const parseType = (value: string): DictType => {
  if (!(value in TABLES)) throw new HttpError(400, 'Неизвестный справочник');
  return value as DictType;
};

const listSql: Record<DictType, string> = {
  species: `SELECT s.id, s.name,
                   (SELECT count(*)::int FROM breed b WHERE b.species_id = s.id) AS usage_count
              FROM species s ORDER BY s.name`,
  breeds: `SELECT b.id, b.name, b.species_id, s.name AS species,
                  (SELECT count(*)::int FROM pet p WHERE p.breed_id = b.id) AS usage_count
             FROM breed b JOIN species s ON s.id = b.species_id ORDER BY s.name, b.name`,
  regions: `SELECT r.id, r.name,
                   ((SELECT count(*)::int FROM pet p WHERE p.region_id = r.id)
                    + (SELECT count(*)::int FROM "user" u WHERE u.region_id = r.id)) AS usage_count
              FROM region r ORDER BY r.name`,
  'document-types': `SELECT d.id, d.name,
                            (SELECT count(*)::int FROM vetdoc v WHERE v.doc_type_id = d.id) AS usage_count
                       FROM doctype d ORDER BY d.name`,
};

export const adminDictionariesRouter = Router();

adminDictionariesRouter.get('/:type', asyncRoute(async (req, res) => {
  if (req.params.type === 'complaint-reasons') {
    res.json(COMPLAINT_REASONS.map((value) => ({
      id: value, name: COMPLAINT_REASON_LABELS[value], usage_count: 0, fixed: true,
    })));
    return;
  }
  const type = parseType(req.params.type);
  const result = await pool.query(listSql[type]);
  res.json(result.rows);
}));

adminDictionariesRouter.post('/:type', asyncRoute(async (req, res) => {
  const type = parseType(req.params.type);
  const schema = z.object({
    name: z.string().trim().min(1).max(120),
    speciesId: z.string().uuid().optional(),
  });
  const input = schema.parse(req.body);
  if (type === 'breeds') {
    if (!input.speciesId) throw badRequest('Укажите вид животного');
    const result = await pool.query<{ id: string }>(
      'INSERT INTO breed (species_id, name) VALUES ($1, $2) RETURNING id',
      [input.speciesId, input.name],
    );
    res.status(201).json({ id: result.rows[0].id });
    return;
  }
  const result = await pool.query<{ id: string }>(
    `INSERT INTO ${TABLES[type]} (name) VALUES ($1) RETURNING id`,
    [input.name],
  );
  res.status(201).json({ id: result.rows[0].id });
}));

adminDictionariesRouter.patch('/:type/:id', asyncRoute(async (req, res) => {
  const type = parseType(req.params.type);
  const id = z.string().uuid().parse(req.params.id);
  const input = z.object({
    name: z.string().trim().min(1).max(120).optional(),
    speciesId: z.string().uuid().optional(),
  }).parse(req.body);
  const sets: string[] = [];
  const values: unknown[] = [];
  if (input.name !== undefined) {
    values.push(input.name);
    sets.push(`name = $${values.length}`);
  }
  if (type === 'breeds' && input.speciesId !== undefined) {
    values.push(input.speciesId);
    sets.push(`species_id = $${values.length}`);
  }
  if (!sets.length) throw badRequest('Нет полей для обновления');
  values.push(id);
  await pool.query(`UPDATE ${TABLES[type]} SET ${sets.join(', ')} WHERE id = $${values.length}`, values);
  res.json({ message: 'Справочник обновлён' });
}));

adminDictionariesRouter.delete('/:type/:id', asyncRoute(async (req, res) => {
  const type = parseType(req.params.type);
  const id = z.string().uuid().parse(req.params.id);
  try {
    await pool.query(`DELETE FROM ${TABLES[type]} WHERE id = $1`, [id]);
  } catch (error) {
    if ((error as { code?: string }).code === '23503') throw conflict('Справочник используется и не может быть удалён');
    throw error;
  }
  res.status(204).end();
}));
