import type { NextFunction, Request, Response } from 'express';
import { forbidden, notFound } from '../common/errors';
import { pool } from '../db/pool';

const ADMIN_ROLES = ['ADMIN', 'MODERATOR'];

/** Единая точка проверки: владелец карточки или администратор. */
export function requirePetOwnerOrAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(forbidden());
    return;
  }
  if (ADMIN_ROLES.includes(req.user.role)) {
    next();
    return;
  }
  Promise.resolve()
    .then(async () => {
      const result = await pool.query<{ owner_id: string }>('SELECT owner_id FROM pet WHERE id = $1', [req.params.id]);
      if (!result.rowCount) throw notFound('Карточка питомца не найдена');
      if (result.rows[0].owner_id !== req.user!.sub) throw forbidden();
      next();
    })
    .catch(next);
}
