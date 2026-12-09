import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireAdmin } from '../../middleware/auth';
import { asyncRoute } from '../../middleware/async';
import { pool } from '../../db/pool';
import { forbidden, notFound } from '../../common/errors';
import * as service from './pets.service';

export const petsRouter = Router();

const petSchema = z.object({
  name: z.string().min(1),
  breedId: z.string().uuid(),
  regionId: z.string().uuid().optional(),
  sex: z.enum(['MALE', 'FEMALE', 'UNKNOWN']).default('UNKNOWN'),
  birthDate: z.string().date().optional(),
  weightKg: z.number().positive().optional(),
  sizeCategory: z.enum(['SMALL', 'MEDIUM', 'LARGE']).optional(),
  heightCm: z.number().int().positive().optional(),
  bodyLengthCm: z.number().int().positive().optional(),
  coatType: z.string().optional(),
  color: z.string().optional(),
  isVaccinated: z.boolean().optional(),
  isSterilized: z.boolean().optional(),
  isTrained: z.boolean().optional(),
  description: z.string().optional(),
});

petsRouter.use(requireAuth);

petsRouter.get(
  '/',
  asyncRoute(async (req, res) => {
    const isAdmin = req.user!.role === 'ADMIN' || req.user!.role === 'MODERATOR';
    res.json(await service.listPets(req.user!.sub, isAdmin));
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
  asyncRoute(async (req, res) => {
    const isAdmin = req.user!.role === 'ADMIN' || req.user!.role === 'MODERATOR';
    const pet = await service.getPetDetails(req.params.id, req.user!.sub, isAdmin);
    if (!isAdmin && !(await isOwner(req.params.id, req.user!.sub))) throw forbidden();
    res.json(pet);
  }),
);

petsRouter.patch(
  '/:id',
  asyncRoute(async (req, res) => {
    const isAdmin = req.user!.role === 'ADMIN' || req.user!.role === 'MODERATOR';
    const input = petSchema.partial().parse(req.body);
    res.json(await service.updatePet(req.params.id, req.user!.sub, isAdmin, input));
  }),
);

petsRouter.delete(
  '/:id',
  asyncRoute(async (req, res) => {
    const isAdmin = req.user!.role === 'ADMIN' || req.user!.role === 'MODERATOR';
    await service.deletePet(req.params.id, req.user!.sub, isAdmin);
    res.status(204).end();
  }),
);

petsRouter.post(
  '/:id/photos',
  asyncRoute(async (req, res) => {
    await service.assertOwner(req.params.id, req.user!.sub, false);
    const input = z.object({ fileId: z.string().uuid(), sortOrder: z.number().int().min(0), isMain: z.boolean().optional() }).parse(req.body);
    const count = await pool.query<{ count: string }>('SELECT count(*)::text AS count FROM photos WHERE pet_id = $1', [req.params.id]);
    if (Number(count.rows[0].count) >= 10) throw forbidden('Можно загрузить не более 10 фотографий');
    await pool.query(
      `INSERT INTO photos (pet_id, file_id, sort_order, is_main, created_at)
       VALUES ($1, $2, $3, $4, now())`,
      [req.params.id, input.fileId, input.sortOrder, input.isMain ?? false],
    );
    res.status(201).json({ message: 'Фотография добавлена' });
  }),
);

petsRouter.post(
  '/:id/documents',
  asyncRoute(async (req, res) => {
    await service.assertOwner(req.params.id, req.user!.sub, false);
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
    res.status(201).json({ id: created.rows[0].id });
  }),
);

petsRouter.post(
  '/:id/publish',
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

async function isOwner(petId: string, userId: string): Promise<boolean> {
  const result = await pool.query<{ owner_id: string }>('SELECT owner_id FROM pet WHERE id = $1', [petId]);
  return !!result.rowCount && result.rows[0].owner_id === userId;
}

export const moderationRouter = Router();
moderationRouter.use(requireAuth, requireAdmin);

moderationRouter.get(
  '/queue',
  asyncRoute(async (_req, res) => {
    const result = await pool.query(
      `SELECT l.id, l.status, l.title, l.created_at, p.name AS pet_name, u.name AS owner
         FROM listing l JOIN pet p ON p.id = l.pet_id JOIN "user" u ON u.id = p.owner_id
        WHERE l.status IN ('PENDING', 'DRAFT') ORDER BY l.created_at`,
    );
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
      commentStatus: z.enum(['PENDING', 'CONFIRMED', 'REJECTED']).optional(),
      vaccinationStatus: z.enum(['PENDING', 'CONFIRMED', 'REJECTED']).optional(),
      sterilizationStatus: z.enum(['PENDING', 'CONFIRMED', 'REJECTED']).optional(),
      trainingStatus: z.enum(['PENDING', 'CONFIRMED', 'REJECTED']).optional(),
    }).parse(req.body);
    const mapped: Record<string, string | undefined> = {
      document_status: flags.documentStatus,
      photo_status: flags.photoStatus,
      moderation_status: flags.moderationStatus,
      comment_status: flags.commentStatus,
      vaccination_status: flags.vaccinationStatus,
      sterilization_status: flags.sterilizationStatus,
      training_status: flags.trainingStatus,
    };
    const filtered = Object.fromEntries(Object.entries(mapped).filter(([, value]) => value !== undefined));
    res.json(await service.setVerification(req.params.id, filtered, req.user!.sub));
  }),
);

export const complaintsRouter = Router();
complaintsRouter.use(requireAuth);

complaintsRouter.post(
  '/',
  asyncRoute(async (req, res) => {
    const input = z.object({
      reason: z.enum(['INACCURATE_DATA', 'FAKE_DOCUMENT', 'PHOTO_MISMATCH', 'OFFENSIVE_CONTENT', 'SPAM', 'OTHER']),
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

complaintsRouter.get(
  '/',
  requireAdmin,
  asyncRoute(async (_req, res) => {
    const result = await pool.query(
      `SELECT c.*, u.name AS complainant FROM complaint c JOIN "user" u ON u.id = c.complainant_id ORDER BY c.created_at DESC`,
    );
    res.json(result.rows);
  }),
);
