import type { Response } from 'express';

/** Отдаём метаданные списка в заголовках, не ломая формат существующих JSON-массивов. */
export function setPagingHeaders(res: Response, total: number, page: number, limit: number): void {
  res.setHeader('X-Total-Count', String(total));
  res.setHeader('X-Page', String(page));
  res.setHeader('X-Page-Size', String(limit));
  res.setHeader('X-Total-Pages', String(Math.max(1, Math.ceil(total / limit))));
}
