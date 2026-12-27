import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { errorHandler, notFoundHandler } from './middleware/error';
import { authRouter } from './modules/auth/auth.routes';
import { complaintsRouter, moderationRouter, petsRouter } from './modules/pets/pets.routes';
import { filesRouter } from './modules/files/files.routes';
import { catalogRouter } from './modules/catalog/catalog.routes';
import { messagesRouter } from './modules/messages/messages.routes';
import { notificationsRouter } from './modules/notifications/notifications.routes';
import { adminRouter } from './modules/admin/admin.routes';
import { dictionariesRouter } from './modules/admin/dictionaries.routes';
import { pool } from './db/pool';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({
    origin: true,
    credentials: true,
    exposedHeaders: ['X-Total-Count', 'X-Page', 'X-Page-Size', 'X-Total-Pages'],
  }));
  app.use(express.json({ limit: '1mb' }));
  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 2000,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      // localhost может прийти как ::1 или 127.0.0.1 — это один и тот же клиент.
      keyGenerator: (req) => {
        const ip = req.ip || req.socket.remoteAddress || 'unknown';
        return ip === '::1' || ip === '::ffff:127.0.0.1' ? '127.0.0.1' : ip;
      },
    }),
  );

  app.get('/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ok', database: 'up' });
    } catch {
      res.status(503).json({ status: 'error', database: 'down' });
    }
  });

  // Версионирование с первого дня (api-design-principles): /api/v1/...
  const v1 = express.Router();
  v1.use('/auth', authRouter);
  v1.use('/pets', petsRouter);
  v1.use('/catalog', catalogRouter);
  v1.use('/files', filesRouter);
  v1.use('/moderation', moderationRouter);
  v1.use('/complaints', complaintsRouter);
  v1.use('/dialogs', messagesRouter);
  v1.use('/notifications', notificationsRouter);
  v1.use('/dictionaries', dictionariesRouter);
  v1.use('/admin', adminRouter);
  app.use('/api/v1', v1);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
