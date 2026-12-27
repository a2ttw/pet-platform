import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireAdmin } from '../../middleware/auth';
import { requirePetOwnerOrAdmin } from '../../middleware/owner';
import { asyncRoute } from '../../middleware/async';
import { pool } from '../../db/pool';
import { badRequest, conflict, forbidden, notFound } from '../../common/errors';
import { COMPLAINT_REASONS } from '../../common/constants';
import { removeFile } from '../files/files.routes';
import { setPagingHeaders } from '../../common/paging';
import * as service from './pets.service';

export const petsRouter = Router();

const petSchema = z.object({
  name: z.string().min(1),
  breedId: z.string().uuid(),
  regionId: z.string().uuid().optional(),
  sex: z.enum(['MALE', 'FEMALE', 'UNKNOWN']).default('UNKNOWN'),
  birthDate: z.string().date().optional(),
  weightKg: z.number().positive().max(999.99).optional(),
  sizeCategory: z.enum(['SMALL', 'MEDIUM', 'LARGE']).optional(),
  heightCm: z.number().int().positive().max(32767).optional(),
  bodyLengthCm: z.number().int().positive().max(32767).optional(),
  coatType: z.string().optional(),
  color: z.string().optional(),
  isVaccinated: z.boolean().optional(),
  isSterilized: z.boolean().optional(),
  isTrained: z.boolean().optional(),
  description: z.string().max(5000).optional(),
  microchipNumber: z.string().trim().max(50).optional(),
  pedigreeNumber: z.string().trim().max(100).optional(),
  title: z.string().trim().max(120).optional(),
  awards: z.string().max(2000).optional(),
  healthNotes: z.string().max(2000).optional(),
  temperament: z.string().trim().max(100).optional(),
  breedingStatus: z.enum(['NONE', 'FOR_BREEDING', 'NOT_FOR_BREEDING']).optional(),
  birthPlace: z.string().trim().max(120).optional(),
  breederName: z.string().trim().max(120).optional(),
});

petsRouter.use(requireAuth);

petsRouter.param('id', (req, _res, next, value) => {
  try {
    z.string().uuid().parse(value);
    next();
  } catch (error) {
    next(error);
  }
});

petsRouter.get(
  '/',
  asyncRoute(async (req, res) => {
    const isAdmin = req.user!.role === 'ADMIN' || req.user!.role === 'MODERATOR';
    const paging = z.object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(50).default(20),
    }).parse(req.query);
    const total = await pool.query<{ count: string }>(
      'SELECT count(*)::text AS count FROM pet WHERE owner_id = $1 AND deleted_at IS NULL',
      [req.user!.sub],
    );
    setPagingHeaders(res, Number(total.rows[0].count), paging.page, paging.limit);
    res.json(await service.listPets(req.user!.sub, isAdmin, paging.page, paging.limit));
  }),
);

petsRouter.post(
  '/',
  asyncRoute(async (req, res) => {
    const input = petSchema.parse(req.body);
    res.status(201).json(await service.createPet(req.user!.sub, input));
  }),
);

petsRouter.get(
  '/:id',
  requirePetOwnerOrAdmin,
  asyncRoute(async (req, res) => {
    const isAdmin = req.user!.role === 'ADMIN' || req.user!.role === 'MODERATOR';
    res.json(await service.getPetDetails(req.params.id, req.user!.sub, isAdmin));
  }),
);

petsRouter.patch(
  '/:id',
  requirePetOwnerOrAdmin,
  asyncRoute(async (req, res) => {
    const isAdmin = req.user!.role === 'ADMIN' || req.user!.role === 'MODERATOR';
    const input = petSchema.partial().parse(req.body);
    res.json(await service.updatePet(req.params.id, req.user!.sub, isAdmin, input));
  }),
);

petsRouter.delete(
  '/:id',
  requirePetOwnerOrAdmin,
  asyncRoute(async (req, res) => {
    const isAdmin = req.user!.role === 'ADMIN' || req.user!.role === 'MODERATOR';
    await service.deletePet(req.params.id, req.user!.sub, isAdmin);
    res.status(204).end();
  }),
);

petsRouter.post(
  '/:id/photos',
  requirePetOwnerOrAdmin,
  asyncRoute(async (req, res) => {
    const input = z.object({ fileId: z.string().uuid(), sortOrder: z.number().int().min(0).optional(), isMain: z.boolean().optional() }).parse(req.body);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const count = await client.query<{ count: string }>('SELECT count(*)::text AS count FROM photos WHERE pet_id = $1', [req.params.id]);
      const total = Number(count.rows[0].count);
      if (total >= 10) throw forbidden('Можно загрузить не более 10 фотографий');
      if (input.isMain) {
        await client.query('UPDATE photos SET is_main = false WHERE pet_id = $1 AND is_main = true', [req.params.id]);
      }
      await client.query(
        `INSERT INTO photos (pet_id, file_id, sort_order, is_main, created_at)
         VALUES ($1, $2, $3, $4, now())`,
        [req.params.id, input.fileId, total, input.isMain ?? total === 0],
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    await service.returnToModeration(req.params.id, req.user!.sub, 'Добавлена фотография — повторная модерация');
    res.status(201).json({ message: 'Фотография добавлена' });
  }),
);

petsRouter.patch(
  '/:id/photos/:photoId/main',
  requirePetOwnerOrAdmin,
  asyncRoute(async (req, res) => {
    const photoId = z.string().uuid().parse(req.params.photoId);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query<{ id: string }>(
        'SELECT id FROM photos WHERE id = $1 AND pet_id = $2',
        [photoId, req.params.id],
      );
      if (!found.rowCount) throw notFound('Фотография не найдена');
      await client.query('UPDATE photos SET is_main = false WHERE pet_id = $1 AND is_main = true', [req.params.id]);
      await client.query('UPDATE photos SET is_main = true WHERE id = $1', [photoId]);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    await service.returnToModeration(req.params.id, req.user!.sub, 'Сменено главное фото — повторная модерация');
    res.json({ message: 'Главная фотография обновлена' });
  }),
);

petsRouter.delete(
  '/:id/photos/:photoId',
  requirePetOwnerOrAdmin,
  asyncRoute(async (req, res) => {
    const photoId = z.string().uuid().parse(req.params.photoId);
    const client = await pool.connect();
    let storagePath = '';
    try {
      await client.query('BEGIN');
      const row = await client.query<{ file_id: string; is_main: boolean; sort_order: number; storage_path: string }>(
        `SELECT ph.file_id, ph.is_main, ph.sort_order, f.storage_path
           FROM photos ph JOIN file f ON f.id = ph.file_id
          WHERE ph.id = $1 AND ph.pet_id = $2`,
        [photoId, req.params.id],
      );
      if (!row.rowCount) throw notFound('Фотография не найдена');
      const photo = row.rows[0];
      storagePath = photo.storage_path;
      await client.query('DELETE FROM photos WHERE id = $1', [photoId]);
      await client.query('DELETE FROM file WHERE id = $1', [photo.file_id]);
      await client.query(
        'UPDATE photos SET sort_order = sort_order - 1 WHERE pet_id = $1 AND sort_order > $2',
        [req.params.id, photo.sort_order],
      );
      if (photo.is_main) {
        const next = await client.query<{ id: string }>(
          'SELECT id FROM photos WHERE pet_id = $1 ORDER BY sort_order LIMIT 1',
          [req.params.id],
        );
        if (next.rowCount) await client.query('UPDATE photos SET is_main = true WHERE id = $1', [next.rows[0].id]);
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    removeFile(storagePath);
    await service.returnToModeration(req.params.id, req.user!.sub, 'Удалена фотография — повторная модерация');
    res.status(204).end();
  }),
);

petsRouter.delete(
  '/:id/documents/:docId',
  requirePetOwnerOrAdmin,
  asyncRoute(async (req, res) => {
    const docId = z.string().uuid().parse(req.params.docId);
    const client = await pool.connect();
    let storagePath = '';
    try {
      await client.query('BEGIN');
      const row = await client.query<{ file_id: string; storage_path: string }>(
        `SELECT d.file_id, f.storage_path
           FROM vetdoc d JOIN file f ON f.id = d.file_id
          WHERE d.id = $1 AND d.pet_id = $2`,
        [docId, req.params.id],
      );
      if (!row.rowCount) throw notFound('Документ не найден');
      storagePath = row.rows[0].storage_path;
      await client.query('DELETE FROM vetdoc WHERE id = $1', [docId]);
      await client.query('DELETE FROM file WHERE id = $1', [row.rows[0].file_id]);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    removeFile(storagePath);
    await service.returnToModeration(req.params.id, req.user!.sub, 'Удалён документ — повторная модерация');
    res.status(204).end();
  }),
);

petsRouter.post(
  '/:id/documents',
  requirePetOwnerOrAdmin,
  asyncRoute(async (req, res) => {
    const input = z.object({
      fileId: z.string().uuid(),
      docTypeId: z.string().uuid(),
      docNumber: z.string().min(1),
      issuedAt: z.string().date().optional(),
      organization: z.string().optional(),
    }).parse(req.body);
    const count = await pool.query<{ count: string }>('SELECT count(*)::text AS count FROM vetdoc WHERE pet_id = $1', [req.params.id]);
    if (Number(count.rows[0].count) >= 20) throw forbidden('Можно добавить не более 20 документов');
    const created = await pool.query<{ id: string }>(
      `INSERT INTO vetdoc (pet_id, file_id, doc_type_id, doc_number, issued_at, organization)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [req.params.id, input.fileId, input.docTypeId, input.docNumber, input.issuedAt || null, input.organization || null],
    );
    await service.returnToModeration(req.params.id, req.user!.sub, 'Добавлен документ — повторная модерация');
    res.status(201).json({ id: created.rows[0].id });
  }),
);

petsRouter.post(
  '/:id/publish',
  requirePetOwnerOrAdmin,
  asyncRoute(async (req, res) => {
    const isAdmin = req.user!.role === 'ADMIN' || req.user!.role === 'MODERATOR';
    await service.publishPet(req.params.id, req.user!.sub, isAdmin);
    res.json({ message: 'Анкета отправлена на модерацию' });
  }),
);

petsRouter.post(
  '/:id/comments',
  asyncRoute(async (req, res) => {
    const text = z.string().min(1).parse(req.body?.text);
    const listing = await pool.query<{ id: string }>('SELECT id FROM listing WHERE pet_id = $1 AND status = \'PUBLISHED\'', [req.params.id]);
    if (!listing.rowCount) throw notFound('Публичная анкета не найдена');
    res.status(201).json(await service.addComment(listing.rows[0].id, req.user!.sub, text));
  }),
);

export const moderationRouter = Router();
moderationRouter.use(requireAuth, requireAdmin);

moderationRouter.param('id', (req, _res, next, value) => {
  try {
    z.string().uuid().parse(value);
    next();
  } catch (error) {
    next(error);
  }
});

moderationRouter.get(
  '/queue',
  asyncRoute(async (req, res) => {
    const paging = z.object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(50).default(20),
    }).parse(req.query);
    const result = await pool.query(
      `SELECT l.id, l.status, l.title AS listing_title, l.created_at,
              p.id AS pet_id, p.name AS pet_name, b.name AS breed, s.name AS species,
              rg.name AS region, u.name AS owner,
              p.sex, p.birth_date, p.weight_kg, p.size_category, p.height_cm, p.body_length_cm,
              p.coat_type, p.color, p.is_vaccinated, p.is_sterilized, p.is_trained,
              p.description, p.microchip_number, p.pedigree_number, p.title, p.awards,
              p.health_notes, p.temperament, p.breeding_status, p.birth_place, p.breeder_name,
              v.photo_status, v.document_status, v.moderation_status,
              v.vaccination_status, v.sterilization_status, v.training_status,
              (SELECT json_agg(json_build_object('photoId', ph.id, 'fileId', f.id,
                                                 'sort', ph.sort_order, 'main', ph.is_main)
                               ORDER BY ph.sort_order)
                 FROM photos ph JOIN file f ON f.id = ph.file_id WHERE ph.pet_id = p.id) AS photos,
              (SELECT json_agg(json_build_object('id', d.id, 'type', t.name, 'number', d.doc_number,
                                                 'status', d.status, 'fileId', f.id)
                               ORDER BY d.created_at)
                 FROM vetdoc d JOIN doctype t ON t.id = d.doc_type_id JOIN file f ON f.id = d.file_id
                WHERE d.pet_id = p.id) AS documents
         FROM listing l
         JOIN pet p ON p.id = l.pet_id
         JOIN "user" u ON u.id = p.owner_id
         JOIN breed b ON b.id = p.breed_id
         JOIN species s ON s.id = b.species_id
          LEFT JOIN region rg ON rg.id = p.region_id
         LEFT JOIN verification v ON v.id = p.verification_id
        WHERE l.status IN ('PENDING', 'DRAFT') AND p.deleted_at IS NULL ORDER BY l.created_at
        LIMIT $1 OFFSET $2`,
      [paging.limit, (paging.page - 1) * paging.limit],
    );
    const total = await pool.query<{ count: string }>(
      `SELECT count(*)::text AS count
         FROM listing l JOIN pet p ON p.id = l.pet_id
        WHERE l.status IN ('PENDING', 'DRAFT') AND p.deleted_at IS NULL`,
    );
    setPagingHeaders(res, Number(total.rows[0].count), paging.page, paging.limit);
    res.json(result.rows);
  }),
);

moderationRouter.patch(
  '/listings/:id',
  asyncRoute(async (req, res) => {
    const input = z.object({
      decision: z.enum(['PUBLISHED', 'REJECTED']),
      reason: z.string().optional(),
    }).parse(req.body);
    await service.moderateListing(req.params.id, input.decision, req.user!.sub, input.reason);
    res.json({ message: 'Решение сохранено' });
  }),
);

moderationRouter.patch(
  '/pets/:id/verification',
  asyncRoute(async (req, res) => {
    const flags = z.object({
      documentStatus: z.enum(['PENDING', 'CONFIRMED', 'REJECTED']).optional(),
      photoStatus: z.enum(['PENDING', 'CONFIRMED', 'REJECTED']).optional(),
      moderationStatus: z.enum(['PENDING', 'CONFIRMED', 'REJECTED']).optional(),
      vaccinationStatus: z.enum(['PENDING', 'CONFIRMED', 'REJECTED']).optional(),
      sterilizationStatus: z.enum(['PENDING', 'CONFIRMED', 'REJECTED']).optional(),
      trainingStatus: z.enum(['PENDING', 'CONFIRMED', 'REJECTED']).optional(),
    }).parse(req.body);
    const mapped: Record<string, string | undefined> = {
      document_status: flags.documentStatus,
      photo_status: flags.photoStatus,
      moderation_status: flags.moderationStatus,
      vaccination_status: flags.vaccinationStatus,
      sterilization_status: flags.sterilizationStatus,
      training_status: flags.trainingStatus,
    };
    const filtered = Object.fromEntries(Object.entries(mapped).filter(([, value]) => value !== undefined));
    res.json(await service.setVerification(req.params.id, filtered, req.user!.sub));
  }),
);

moderationRouter.patch(
  '/photos/:id',
  asyncRoute(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const status = z.enum(['CONFIRMED', 'REJECTED']).parse(req.body?.status);
    await service.moderatePhoto(id, status, req.user!.sub);
    res.json({ message: 'Решение по фотографии сохранено' });
  }),
);

moderationRouter.patch(
  '/documents/:id',
  asyncRoute(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const status = z.enum(['CONFIRMED', 'REJECTED']).parse(req.body?.status);
    await service.moderateDocument(id, status, req.user!.sub);
    res.json({ message: 'Решение по документу сохранено' });
  }),
);

moderationRouter.patch(
  '/users/:id/block',
  asyncRoute(async (req, res) => {
    const reason = z.string().min(1).parse(req.body?.reason);
    if (req.params.id === req.user!.sub) throw forbidden('Нельзя заблокировать себя');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO blacklist (user_id, admin_id, reason) VALUES ($1, $2, $3)`,
        [req.params.id, req.user!.sub, reason],
      );
      await client.query(`UPDATE "user" SET status = 'BLOCKED' WHERE id = $1`, [req.params.id]);
      await client.query('DELETE FROM session WHERE user_id = $1', [req.params.id]);
      await client.query(
        `INSERT INTO audit (user_id, action, entity_type, entity_id, details)
         VALUES ($1, 'USER_BLOCKED', 'USER', $2, $3::jsonb)`,
        [req.user!.sub, req.params.id, JSON.stringify({ reason })],
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    res.json({ message: 'Пользователь заблокирован' });
  }),
);

moderationRouter.patch(
  '/users/:id/unblock',
  asyncRoute(async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `UPDATE blacklist SET unblocked_at = now() WHERE user_id = $1 AND unblocked_at IS NULL`,
        [req.params.id],
      );
      await client.query(`UPDATE "user" SET status = 'ACTIVE' WHERE id = $1`, [req.params.id]);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    res.json({ message: 'Пользователь разблокирован' });
  }),
);

export const complaintsRouter = Router();
complaintsRouter.use(requireAuth);

complaintsRouter.post(
  '/',
  asyncRoute(async (req, res) => {
    const input = z.object({
      reason: z.enum(COMPLAINT_REASONS),
      targetType: z.enum(['LISTING', 'COMMENT', 'USER']),
      targetId: z.string().uuid(),
      text: z.string().min(1),
    }).parse(req.body);
    const created = await pool.query<{ id: string }>(
      `INSERT INTO complaint (complainant_id, reason, target_type, target_id, text)
       VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [req.user!.sub, input.reason, input.targetType, input.targetId, input.text],
    );
    res.status(201).json({ id: created.rows[0].id });
  }),
);

complaintsRouter.patch(
  '/:id',
  requireAdmin,
  asyncRoute(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const input = z.object({
      decision: z.enum(['RESOLVED', 'REJECTED']),
      action: z.enum(['NONE', 'HIDE_LISTING', 'HIDE_COMMENT', 'BLOCK_USER']).default('NONE'),
      resolution: z.string().trim().min(1).max(1000),
    }).parse(req.body);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const complaint = await client.query<{
        complainant_id: string;
        target_type: string;
        target_id: string;
        status: string;
      }>('SELECT complainant_id, target_type, target_id, status FROM complaint WHERE id = $1 FOR UPDATE', [id]);
      if (!complaint.rowCount) throw notFound('Жалоба не найдена');
      if (!['NEW', 'IN_REVIEW'].includes(complaint.rows[0].status)) throw conflict('Жалоба уже обработана');

      const row = complaint.rows[0];
      const expected: Record<string, string> = {
        HIDE_LISTING: 'LISTING', HIDE_COMMENT: 'COMMENT', BLOCK_USER: 'USER',
      };
      if (input.action !== 'NONE' && expected[input.action] !== row.target_type) {
        throw badRequest('Действие не соответствует типу цели жалобы');
      }
      if (input.action === 'HIDE_LISTING') {
        await client.query(`UPDATE listing SET status = 'ARCHIVED', updated_at = now() WHERE id = $1`, [row.target_id]);
      } else if (input.action === 'HIDE_COMMENT') {
        await client.query(`UPDATE comment SET status = 'HIDDEN' WHERE id = $1`, [row.target_id]);
      } else if (input.action === 'BLOCK_USER') {
        await client.query(
          `INSERT INTO blacklist (user_id, admin_id, reason) VALUES ($1, $2, $3)
           ON CONFLICT (user_id) WHERE unblocked_at IS NULL DO NOTHING`,
          [row.target_id, req.user!.sub, input.resolution],
        );
        await client.query(`UPDATE "user" SET status = 'BLOCKED' WHERE id = $1`, [row.target_id]);
        await client.query('DELETE FROM session WHERE user_id = $1', [row.target_id]);
      }

      await client.query(
        `UPDATE complaint SET status = $2, resolved_by = $3, resolved_at = now(), resolution = $4 WHERE id = $1`,
        [id, input.decision, req.user!.sub, input.resolution],
      );
      await client.query(
        `INSERT INTO audit (user_id, action, entity_type, entity_id, details)
         VALUES ($1, 'COMPLAINT_RESOLVED', 'COMPLAINT', $2, $3::jsonb)`,
        [req.user!.sub, id, JSON.stringify({ decision: input.decision, action: input.action, resolution: input.resolution })],
      );
      await client.query(
        `INSERT INTO notification (user_id, type, title, text, link)
         VALUES ($1, 'COMPLAINT_RESOLVED', 'Жалоба рассмотрена', $2, $3)`,
        [row.complainant_id, input.resolution, '/admin'],
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    res.json({ message: 'Решение по жалобе сохранено' });
  }),
);

complaintsRouter.get(
  '/',
  requireAdmin,
  asyncRoute(async (req, res) => {
    const paging = z.object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(50).default(20),
      status: z.enum(['open', 'resolved', 'all']).default('open'),
    }).parse(req.query);
    const statusWhere = paging.status === 'open'
      ? `WHERE c.status IN ('NEW', 'IN_REVIEW')`
      : paging.status === 'resolved'
        ? `WHERE c.status IN ('RESOLVED', 'REJECTED')`
        : '';
    const result = await pool.query(
      `SELECT c.*, u.name AS complainant,
              CASE c.target_type
                WHEN 'LISTING' THEN l.title WHEN 'COMMENT' THEN left(co.text, 160) WHEN 'USER' THEN tu.name
              END AS target_label,
              CASE c.target_type
                WHEN 'LISTING' THEN lp.name WHEN 'COMMENT' THEN cu.name WHEN 'USER' THEN tu.email
              END AS target_subject,
              CASE c.target_type
                WHEN 'LISTING' THEN l.status WHEN 'COMMENT' THEN co.status WHEN 'USER' THEN tu.status
              END AS target_status,
              lp.id AS target_pet_id
         FROM complaint c
         JOIN "user" u ON u.id = c.complainant_id
         LEFT JOIN listing l ON c.target_type = 'LISTING' AND l.id = c.target_id
         LEFT JOIN pet lp ON lp.id = l.pet_id
         LEFT JOIN comment co ON c.target_type = 'COMMENT' AND co.id = c.target_id
         LEFT JOIN "user" cu ON cu.id = co.author_id
         LEFT JOIN "user" tu ON c.target_type = 'USER' AND tu.id = c.target_id
        ${statusWhere}
         ORDER BY c.created_at DESC LIMIT $1 OFFSET $2`,
      [paging.limit, (paging.page - 1) * paging.limit],
    );
    const total = await pool.query<{ count: string }>(`SELECT count(*)::text AS count FROM complaint c ${statusWhere}`);
    setPagingHeaders(res, Number(total.rows[0].count), paging.page, paging.limit);
    res.json(result.rows);
  }),
);
