import type { NextFunction, Request, Response } from 'express';
import { forbidden, unauthorized } from '../common/errors';
import { verifyAccessToken } from '../common/security';

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.get('Authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) {
    next(unauthorized());
    return;
  }
  try {
    req.user = verifyAccessToken(token);
    if (req.user.status !== 'ACTIVE') {
      next(unauthorized('Пользователь заблокирован или удалён'));
      return;
    }
    next();
  } catch {
    next(unauthorized('Недействительный или истёкший токен'));
  }
}

export function requireRole(...roles: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(unauthorized());
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(forbidden());
      return;
    }
    next();
  };
}

export const requireAdmin = requireRole('MODERATOR', 'ADMIN');
