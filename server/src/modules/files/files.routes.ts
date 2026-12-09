import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { config } from '../../config/env';
import { badRequest, forbidden, notFound } from '../../common/errors';
import { pool } from '../../db/pool';
import { asyncRoute } from '../../middleware/async';
import { requireAuth } from '../../middleware/auth';

export const filesRouter = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxDocBytes } });

const PHOTO_MIMES = ['image/jpeg', 'image/png'];
const DOC_MIMES = ['application/pdf', 'image/jpeg', 'image/png'];
const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'application/pdf': 'pdf',
};

filesRouter.post(
  '/upload',
  requireAuth,
  upload.single('file'),
  asyncRoute(async (req, res) => {
    const kind = z.enum(['photo', 'document']).parse(req.body.kind);
    if (!req.file) throw badRequest('Файл не загружен');
    const allowed = kind === 'photo' ? PHOTO_MIMES : DOC_MIMES;
    if (!allowed.includes(req.file.mimetype)) throw badRequest('Неподдерживаемый формат файла');
    const limit = kind === 'photo' ? config.maxPhotoBytes : config.maxDocBytes;
    if (req.file.size > limit) throw badRequest(`Размер файла превышает ${Math.round(limit / 1024 / 1024)} МБ`);

    fs.mkdirSync(config.uploadDir, { recursive: true });
    const storedName = `${crypto.randomUUID()}.${EXT[req.file.mimetype]}`;
    const storagePath = path.join(config.uploadDir, storedName);
    fs.writeFileSync(storagePath, req.file.buffer);

    const created = await pool.query<{ id: string }>(
      `INSERT INTO file (storage_path, uploaded_by, original_name, mime_type, size_bytes)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [storagePath, req.user!.sub, req.file.originalname, req.file.mimetype, req.file.size],
    );
    res.status(201).json({
      id: created.rows[0].id,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      url: `/api/files/${created.rows[0].id}/content`,
    });
  }),
);

filesRouter.get(
  '/:id/content',
  requireAuth,
  asyncRoute(async (req, res) => {
    const result = await pool.query<{ storage_path: string; mime_type: string; uploaded_by: string }>(
      'SELECT storage_path, mime_type, uploaded_by FROM file WHERE id = $1',
      [req.params.id],
    );
    if (!result.rowCount) throw notFound('Файл не найден');
    const file = result.rows[0];
    const isAdmin = req.user!.role === 'ADMIN' || req.user!.role === 'MODERATOR';
    if (file.uploaded_by !== req.user!.sub && !isAdmin) {
      const publicFile = await pool.query(
        `SELECT 1 FROM photos ph
           JOIN file f ON f.id = ph.file_id
           JOIN listing l ON l.pet_id = ph.pet_id AND l.status = 'PUBLISHED'
          WHERE f.id = $1 LIMIT 1`,
        [req.params.id],
      );
      if (!publicFile.rowCount) throw forbidden();
    }
    res.setHeader('Content-Type', file.mime_type);
    res.sendFile(file.storage_path);
  }),
);
