import { Router } from 'express';
import { z } from 'zod';
import { notFound } from '../../common/errors';
import { pool } from '../../db/pool';
import { asyncRoute } from '../../middleware/async';
import { requireAuth } from '../../middleware/auth';
import { setPagingHeaders } from '../../common/paging';

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

const pagingSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  unreadOnly: z.preprocess((value) => value === 'true' || value === true, z.boolean()).default(false),
});

notificationsRouter.get(
  '/',
  asyncRoute(async (req, res) => {
    const paging = pagingSchema.parse(req.query);
    const result = await pool.query(
      `SELECT id, type, title, text, link, is_read, created_at
         FROM notification
        WHERE user_id = $1 AND ($3 = false OR is_read = false)
        ORDER BY created_at DESC LIMIT $2 OFFSET $4`,
      [req.user!.sub, paging.limit, paging.unreadOnly, (paging.page - 1) * paging.limit],
    );
    const total = await pool.query<{ count: string }>(
      'SELECT count(*)::text AS count FROM notification WHERE user_id = $1 AND ($2 = false OR is_read = false)',
      [req.user!.sub, paging.unreadOnly],
    );
    setPagingHeaders(res, Number(total.rows[0].count), paging.page, paging.limit);
    res.json(result.rows);
  }),
);

notificationsRouter.patch(
  '/:id/read',
  asyncRoute(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const result = await pool.query(
      'UPDATE notification SET is_read = true WHERE id = $1 AND user_id = $2 RETURNING id',
      [id, req.user!.sub],
    );
    if (!result.rowCount) throw notFound('Уведомление не найдено');
    res.json({ message: 'Уведомление прочитано' });
  }),
);

notificationsRouter.patch(
  '/read-all',
  asyncRoute(async (req, res) => {
    await pool.query('UPDATE notification SET is_read = true WHERE user_id = $1 AND is_read = false', [req.user!.sub]);
    res.json({ message: 'Все уведомления прочитаны' });
  }),
);
