import { Router } from 'express';
import { z } from 'zod';
import { badRequest, forbidden, notFound } from '../../common/errors';
import { pool } from '../../db/pool';
import { asyncRoute } from '../../middleware/async';
import { broadcast } from '../../realtime';
import { setPagingHeaders } from '../../common/paging';
import { requireAuth } from '../../middleware/auth';

export const messagesRouter = Router();
messagesRouter.use(requireAuth);

const uuid = () => z.string().uuid();

async function assertParticipant(dialogId: string, userId: string): Promise<void> {
  const result = await pool.query('SELECT 1 FROM participant WHERE dialog_id = $1 AND user_id = $2', [dialogId, userId]);
  if (!result.rowCount) throw forbidden('Вы не участник этого диалога');
}

async function assertNotBlocked(userIds: string[]): Promise<void> {
  const result = await pool.query<{ user_id: string }>(
    `SELECT DISTINCT user_id FROM blacklist WHERE user_id = ANY($1::uuid[]) AND unblocked_at IS NULL`,
    [userIds],
  );
  if (result.rowCount) throw forbidden('Один из пользователей заблокирован');
}

messagesRouter.post(
  '/',
  asyncRoute(async (req, res) => {
    const participantId = uuid().parse(req.body?.participantId);
    if (participantId === req.user!.sub) throw badRequest('Нельзя создать диалог с собой');
    const exists = await pool.query('SELECT 1 FROM "user" WHERE id = $1', [participantId]);
    if (!exists.rowCount) throw notFound('Пользователь не найден');
    await assertNotBlocked([req.user!.sub, participantId]);

    const me = req.user!.sub;
    const low = me < participantId ? me : participantId;
    const high = me < participantId ? participantId : me;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      // Один диалог на пару: повторный «Начать диалог» возвращает существующий.
      const existing = await client.query<{ id: string }>(
        'SELECT id FROM dialog WHERE user_low = $1 AND user_high = $2',
        [low, high],
      );
      if (existing.rowCount) {
        await client.query('COMMIT');
        res.status(200).json({ id: existing.rows[0].id });
        return;
      }
      const created = await client.query<{ id: string }>(
        `INSERT INTO dialog (initiator_id, user_low, user_high) VALUES ($1, $2, $3) RETURNING id`,
        [me, low, high],
      );
      const dialogId = created.rows[0].id;
      await client.query(
        `INSERT INTO participant (dialog_id, user_id) VALUES ($1, $2), ($1, $3)`,
        [dialogId, me, participantId],
      );
      await client.query('COMMIT');
      res.status(201).json({ id: dialogId });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }),
);

messagesRouter.get(
  '/',
  asyncRoute(async (req, res) => {
    const paging = z.object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(50),
    }).parse(req.query);
    const result = await pool.query(
      `SELECT d.id, d.created_at, d.last_message_at, u.name AS interlocutor, u.id AS interlocutor_id,
              (SELECT m.text FROM message m WHERE m.dialog_id = d.id ORDER BY m.sent_at DESC LIMIT 1) AS last_message,
              (SELECT count(*)::int FROM message m
                WHERE m.dialog_id = d.id AND m.sender_id <> $1 AND m.read_at IS NULL) AS unread
         FROM dialog d
         JOIN participant me ON me.dialog_id = d.id AND me.user_id = $1
         JOIN participant other ON other.dialog_id = d.id AND other.user_id <> $1
         JOIN "user" u ON u.id = other.user_id
        ORDER BY COALESCE(d.last_message_at, d.created_at) DESC
        LIMIT $2 OFFSET $3`,
      [req.user!.sub, paging.limit, (paging.page - 1) * paging.limit],
    );
    const total = await pool.query<{ count: string }>(
      'SELECT count(*)::text AS count FROM participant WHERE user_id = $1',
      [req.user!.sub],
    );
    setPagingHeaders(res, Number(total.rows[0].count), paging.page, paging.limit);
    res.json(result.rows);
  }),
);

messagesRouter.get(
  '/:id/messages',
  asyncRoute(async (req, res) => {
    const dialogId = uuid().parse(req.params.id);
    await assertParticipant(dialogId, req.user!.sub);
    const paging = z.object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(50),
    }).parse(req.query);
    const result = await pool.query(
      `SELECT m.id, m.text, m.sent_at, m.read_at, m.sender_id, u.name AS sender
         FROM message m JOIN "user" u ON u.id = m.sender_id
        WHERE m.dialog_id = $1 ORDER BY m.sent_at ASC
        LIMIT $2 OFFSET $3`,
      [dialogId, paging.limit, (paging.page - 1) * paging.limit],
    );
    res.json(result.rows);
  }),
);

messagesRouter.post(
  '/:id/messages',
  asyncRoute(async (req, res) => {
    const dialogId = uuid().parse(req.params.id);
    const text = z.string().trim().min(1).max(5000).parse(req.body?.text);
    await assertParticipant(dialogId, req.user!.sub);
    const others = await pool.query<{ user_id: string }>(
      'SELECT user_id FROM participant WHERE dialog_id = $1 AND user_id <> $2',
      [dialogId, req.user!.sub],
    );
    await assertNotBlocked([req.user!.sub, ...others.rows.map((row) => row.user_id)]);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const created = await client.query<{ id: string; sent_at: Date }>(
        `INSERT INTO message (dialog_id, sender_id, text) VALUES ($1, $2, $3) RETURNING id, sent_at`,
        [dialogId, req.user!.sub, text],
      );
      await client.query('UPDATE dialog SET last_message_at = $2 WHERE id = $1', [dialogId, created.rows[0].sent_at]);
      for (const other of others.rows) {
        await client.query(
          `INSERT INTO notification (user_id, type, title, text, link)
           VALUES ($1, 'MESSAGE', 'Новое личное сообщение', $2, $3)`,
          [other.user_id, text.slice(0, 120), `/messages/${dialogId}`],
        );
      }
      await client.query('COMMIT');
      broadcast([req.user!.sub, ...others.rows.map((row) => row.user_id)], {
        type: 'message',
        dialogId,
        id: created.rows[0].id,
        senderId: req.user!.sub,
        text,
        sentAt: created.rows[0].sent_at,
      });
      broadcast(others.rows.map((row) => row.user_id), {
        type: 'notification',
        title: 'Новое личное сообщение',
        text: text.slice(0, 120),
      });
      res.status(201).json({ id: created.rows[0].id });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }),
);

messagesRouter.patch(
  '/:id/read',
  asyncRoute(async (req, res) => {
    const dialogId = uuid().parse(req.params.id);
    await assertParticipant(dialogId, req.user!.sub);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('UPDATE participant SET last_read_at = now() WHERE dialog_id = $1 AND user_id = $2', [dialogId, req.user!.sub]);
      await client.query('UPDATE message SET read_at = now() WHERE dialog_id = $1 AND sender_id <> $2 AND read_at IS NULL', [dialogId, req.user!.sub]);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    res.json({ message: 'Сообщения прочитаны' });
  }),
);
