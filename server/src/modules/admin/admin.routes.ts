import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../db/pool';
import { asyncRoute } from '../../middleware/async';
import { requireAuth, requireAdmin } from '../../middleware/auth';
import { adminDictionariesRouter } from './dictionaries.routes';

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
              EXISTS (SELECT 1 FROM blacklist b WHERE b.user_id = u.id AND b.unblocked_at IS NULL) AS blocked
         FROM "user" u JOIN role r ON r.id = u.role_id
        ORDER BY u.created_at DESC LIMIT $1 OFFSET $2`,
      [p.limit, (p.page - 1) * p.limit],
    );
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
    const values: unknown[] = [p.limit, (p.page - 1) * p.limit];
    if (p.action) { values.push(p.action); conditions.push(`action = $${values.length}`); }
    if (p.entityType) { values.push(p.entityType); conditions.push(`entity_type = $${values.length}`); }
    const result = await pool.query(
      `SELECT a.id, a.action, a.entity_type, a.entity_id, a.details, a.created_at, u.name AS user
         FROM audit a JOIN "user" u ON u.id = a.user_id
        ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''}
        ORDER BY a.created_at DESC LIMIT $1 OFFSET $2`,
      values,
    );
    res.json(result.rows);
  }),
);

adminRouter.use('/dictionaries', adminDictionariesRouter);
