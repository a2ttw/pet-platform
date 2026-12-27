import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../db/pool';
import { asyncRoute } from '../../middleware/async';
import { requireAuth, requireAdmin } from '../../middleware/auth';
import { adminDictionariesRouter } from './dictionaries.routes';
import { setPagingHeaders } from '../../common/paging';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);

const paging = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

adminRouter.get(
  '/users',
  asyncRoute(async (req, res) => {
    const p = paging.parse(req.query);
    const result = await pool.query(
      `SELECT u.id, u.email, u.name, u.status, r.name AS role, u.created_at,
              u.email_confirmed_at,
              EXISTS (SELECT 1 FROM blacklist b WHERE b.user_id = u.id AND b.unblocked_at IS NULL) AS blocked
         FROM "user" u JOIN role r ON r.id = u.role_id
        ORDER BY u.created_at DESC LIMIT $1 OFFSET $2`,
      [p.limit, (p.page - 1) * p.limit],
    );
    const total = await pool.query<{ count: string }>('SELECT count(*)::text AS count FROM "user"');
    setPagingHeaders(res, Number(total.rows[0].count), p.page, p.limit);
    res.json(result.rows);
  }),
);

adminRouter.get(
  '/pets',
  asyncRoute(async (req, res) => {
    const p = z.object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(50).default(20),
    }).parse(req.query);
    const result = await pool.query(
      `SELECT p.id, p.name, p.sex, p.owner_id, u.name AS owner,
              b.name AS breed, s.name AS species,
              v.photo_status, v.document_status, v.moderation_status,
              v.vaccination_status, v.sterilization_status, v.training_status,
              (SELECT f.id FROM photos ph JOIN file f ON f.id = ph.file_id
                WHERE ph.pet_id = p.id AND ph.is_main = true ORDER BY ph.sort_order LIMIT 1) AS photo_id,
              l.status AS listing_status,
              EXISTS (SELECT 1 FROM photos ph WHERE ph.pet_id = p.id) AS has_photo,
              EXISTS (SELECT 1 FROM vetdoc d WHERE d.pet_id = p.id) AS has_documents
         FROM pet p
         JOIN "user" u ON u.id = p.owner_id
         JOIN breed b ON b.id = p.breed_id
         JOIN species s ON s.id = b.species_id
         LEFT JOIN verification v ON v.id = p.verification_id
         LEFT JOIN listing l ON l.pet_id = p.id
        WHERE p.deleted_at IS NULL ORDER BY p.created_at DESC LIMIT $1 OFFSET $2`,
      [p.limit, (p.page - 1) * p.limit],
    );
    const total = await pool.query<{ count: string }>('SELECT count(*)::text AS count FROM pet WHERE deleted_at IS NULL');
    setPagingHeaders(res, Number(total.rows[0].count), p.page, p.limit);
    res.json(result.rows);
  }),
);

adminRouter.get(
  '/audit',
  asyncRoute(async (req, res) => {
    const p = paging.extend({
      action: z.string().max(50).optional(),
      entityType: z.string().max(50).optional(),
    }).parse(req.query);
    const conditions: string[] = [];
    const filterValues: unknown[] = [];
    if (p.action) { filterValues.push(p.action); conditions.push(`a.action = $${filterValues.length}`); }
    if (p.entityType) { filterValues.push(p.entityType); conditions.push(`a.entity_type = $${filterValues.length}`); }
    const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT a.id, a.action, a.entity_type, a.entity_id, a.details, a.created_at, u.name AS user
         FROM audit a JOIN "user" u ON u.id = a.user_id
        ${whereSql}
        ORDER BY a.created_at DESC LIMIT $${filterValues.length + 1} OFFSET $${filterValues.length + 2}`,
      [...filterValues, p.limit, (p.page - 1) * p.limit],
    );
    const total = await pool.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM audit a ${whereSql}`,
      filterValues,
    );
    setPagingHeaders(res, Number(total.rows[0].count), p.page, p.limit);
    res.json(result.rows);
  }),
);

adminRouter.use('/dictionaries', adminDictionariesRouter);
