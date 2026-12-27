import { Button } from './Button';

const pageList = (current: number, pages: number): Array<number | '…'> => {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const set = new Set([1, pages, current, current - 1, current + 1]);
  if (current <= 2) [3, 4].forEach((n) => set.add(n));
  if (current >= pages - 1) [pages - 2, pages - 3].forEach((n) => set.add(n));
  const sorted = [...set].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const result: Array<number | '…'> = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) result.push('…');
    result.push(n);
  });
  return result;
};

export function Pager({
  page,
  pages,
  total,
  limit,
  onPage,
  onLimit,
  label = 'Страницы',
}: {
  page: number;
  pages: number;
  total: number;
  limit: number;
  onPage: (page: number) => void;
  onLimit?: (limit: number) => void;
  label?: string;
}) {
  if (pages <= 1 && !onLimit) return null;
  return (
    <nav className="pager" aria-label={label}>
      <Button variant="secondary" disabled={page <= 1} onClick={() => onPage(1)} aria-label="Первая страница">«</Button>
      <Button variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>Назад</Button>
      {pageList(page, Math.max(1, pages)).map((item, index) => (
        item === '…'
          ? <span key={`gap-${index}`} className="pager-ellipsis" aria-hidden="true">…</span>
          : <Button key={item} variant={item === page ? 'primary' : 'secondary'}
              aria-current={item === page ? 'page' : undefined}
              onClick={() => onPage(item)}>{item}</Button>
      ))}
      <Button variant="secondary" disabled={page >= pages} onClick={() => onPage(page + 1)}>Вперёд</Button>
      <Button variant="secondary" disabled={page >= pages} onClick={() => onPage(pages)} aria-label="Последняя страница">»</Button>
      {onLimit && (
        <label className="pager-size">
          На странице:{' '}
          <select value={limit} onChange={(e) => onLimit(Number(e.target.value))}>
            {[...new Set([12, 20, 24, 48, limit])].sort((a, b) => a - b).map((value) => (
              <option key={value} value={value}>{value}</option>
            ))}
          </select>
        </label>
      )}
      <span className="card-meta">Всего: {total}</span>
    </nav>
  );
}
