import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { errorHandler, notFoundHandler } from './middleware/error';
import { authRouter } from './modules/auth/auth.routes';
import { complaintsRouter, moderationRouter, petsRouter } from './modules/pets/pets.routes';
import { filesRouter } from './modules/files/files.routes';
import { catalogRouter } from './modules/catalog/catalog.routes';
import { pool } from './db/pool';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 300,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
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
  app.use('/api/v1', v1);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
