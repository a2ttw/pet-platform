import fs from 'node:fs';
import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { config } from '../../config/env';
import { badRequest, forbidden, notFound, unauthorized } from '../../common/errors';
import { signFileToken, verifyFileToken } from '../../common/security';
import { pool } from '../../db/pool';
import { asyncRoute } from '../../middleware/async';
import { requireAuth } from '../../middleware/auth';

export const filesRouter = Router();

const PHOTO_MIMES = ['image/jpeg', 'image/png'];
const DOC_MIMES = ['application/pdf', 'image/jpeg', 'image/png'];
const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'application/pdf': 'pdf',
};

fs.mkdirSync(config.uploadDir, { recursive: true });

// Потоковая запись на диск: не держим до 25 МБ на файл в памяти процесса.
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, config.uploadDir),
    filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}.${EXT[file.mimetype] || 'bin'}`),
  }),
  limits: { fileSize: config.maxDocBytes },
});

export const removeFile = (filePath?: string) => {
  if (filePath) fs.promises.unlink(filePath).catch(() => undefined);
};

filesRouter.post(
  '/upload',
  requireAuth,
  upload.single('file'),
  asyncRoute(async (req, res) => {
    const kind = z.enum(['photo', 'document']).parse(req.body.kind);
    if (!req.file) throw badRequest('Файл не загружен');
    const allowed = kind === 'photo' ? PHOTO_MIMES : DOC_MIMES;
    const limit = kind === 'photo' ? config.maxPhotoBytes : config.maxDocBytes;
    if (!allowed.includes(req.file.mimetype) || req.file.size > limit) {
      removeFile(req.file.path);
      throw badRequest(
        !allowed.includes(req.file.mimetype)
          ? 'Неподдерживаемый формат файла'
          : `Размер файла превышает ${Math.round(limit / 1024 / 1024)} МБ`,
      );
    }

    try {
      const created = await pool.query<{ id: string }>(
        `INSERT INTO file (storage_path, uploaded_by, original_name, mime_type, size_bytes)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [req.file.path, req.user!.sub, req.file.originalname, req.file.mimetype, req.file.size],
      );
      res.status(201).json({
        id: created.rows[0].id,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
        url: `/api/v1/files/${created.rows[0].id}/content`,
      });
    } catch (error) {
      removeFile(req.file.path);
      throw error;
    }
  }),
);

// Токен выдаётся только аутентифицированному пользователю и действует 10 минут.
// Используется в <img src> и ссылке «открыть в новой вкладке», куда нельзя передать Bearer-заголовок.
filesRouter.post(
  '/:id/view-token',
  requireAuth,
  asyncRoute(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const file = await pool.query('SELECT 1 FROM file WHERE id = $1', [id]);
    if (!file.rowCount) throw notFound('Файл не найден');
    res.json({
      token: signFileToken({
        sub: req.user!.sub,
        role: req.user!.role,
        status: req.user!.status,
        purpose: 'file',
        fileId: id,
      }),
    });
  }),
);

filesRouter.get(
  '/:id/content',
  asyncRoute(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const result = await pool.query<{ storage_path: string; mime_type: string; uploaded_by: string }>(
      'SELECT storage_path, mime_type, uploaded_by FROM file WHERE id = $1',
      [id],
    );
    if (!result.rowCount) throw notFound('Файл не найден');
    const file = result.rows[0];
    let user = req.user;
    const queryToken = z.string().optional().parse(req.query.token);
    if (!user && queryToken) {
      try {
        const payload = verifyFileToken(queryToken);
        if (payload.fileId !== id) throw new Error('Токен выдан для другого файла');
        const current = await pool.query<{ status: string }>('SELECT status FROM "user" WHERE id = $1', [payload.sub]);
        if (current.rows[0]?.status !== 'ACTIVE') throw unauthorized('Пользователь заблокирован или удалён');
        user = { sub: payload.sub, role: payload.role, status: current.rows[0].status };
      } catch {
        throw unauthorized('Недействительный или истёкший токен файла');
      }
    }
    const isAdmin = !!user && (user.role === 'ADMIN' || user.role === 'MODERATOR');
    const isOwner = !!user && file.uploaded_by === user.sub;
    if (!isOwner && !isAdmin) {
      const publicFile = await pool.query(
        `SELECT 1 FROM photos ph
           JOIN listing l ON l.pet_id = ph.pet_id AND l.status = 'PUBLISHED'
          WHERE ph.file_id = $1
         UNION ALL
         SELECT 1 FROM vetdoc d
           JOIN listing l ON l.pet_id = d.pet_id AND l.status = 'PUBLISHED'
          WHERE d.file_id = $1 AND d.status = 'CONFIRMED'
         LIMIT 1`,
        [id],
      );
      if (!publicFile.rowCount) throw forbidden();
    }
    res.setHeader('Content-Type', file.mime_type);
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'private, max-age=60');
    res.sendFile(file.storage_path);
  }),
);
