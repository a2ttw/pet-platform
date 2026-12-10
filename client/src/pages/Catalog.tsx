import { useEffect, useState } from 'react';
import { endpoints, type CatalogPage } from '../api';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Link } from '../components/Link';

export function Catalog() {
  const [page, setPage] = useState<CatalogPage | null>(null);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState(() => {
    const params = new URLSearchParams(location.search);
    return {
      q: params.get('q') || '',
      species: params.get('species') || '',
      sex: params.get('sex') || '',
      page: Number(params.get('page') || 1),
    };
  });

  useEffect(() => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value && !(key === 'page' && Number(value) === 1)) params.set(key, String(value));
    });
    history.replaceState(null, '', `${location.pathname}?${params.toString()}`);
    endpoints.catalog(params).then(setPage).catch((e: Error) => setError(e.message));
  }, [filters]);

  return (
    <>
      <h1>Каталог питомцев</h1>
      <div className="filters">
        <input aria-label="Поиск" placeholder="Имя или описание…" value={filters.q}
          onChange={(e) => setFilters({ ...filters, q: e.target.value, page: 1 })} />
        <input aria-label="Вид" placeholder="Кошка или Собака" value={filters.species}
          onChange={(e) => setFilters({ ...filters, species: e.target.value, page: 1 })} />
        <select aria-label="Пол" value={filters.sex}
          onChange={(e) => setFilters({ ...filters, sex: e.target.value, page: 1 })}>
          <option value="">Любой пол</option>
          <option value="MALE">Мужской</option>
          <option value="FEMALE">Женский</option>
        </select>
      </div>
      {error && <p className="error" role="status" aria-live="polite">{error}</p>}
      {!page && !error && <p>Загрузка…</p>}
      {page && (
        <>
          <p className="card-meta">Найдено: {page.total}</p>
          {page.items.length ? (
            <div className="grid">
              {page.items.map((item) => (
                <Card key={item.listing_id}>
                  {item.photo_id && (
                    <img className="card-photo" src={`/api/v1/files/${item.photo_id}/content`}
                      alt={item.name} width={400} height={300} loading="lazy" />
                  )}
                  <h3><Link to={`/pet/${item.pet_id}`}>{item.name}</Link></h3>
                  <p className="card-meta">{item.species} · {item.breed} · {item.region || 'регион не указан'}</p>
                </Card>
              ))}
            </div>
          ) : (
            <Card>
              <p>Анкет пока нет. Загляните позже или <Link to="/register">создайте свою карточку</Link>.</p>
            </Card>
          )}
          {page.total > page.limit && (
            <p>
              <Button variant="secondary" disabled={page.page === 1}
                onClick={() => setFilters({ ...filters, page: page.page - 1 })}>Назад</Button>{' '}
              <span className="card-meta">Страница {page.page}</span>{' '}
              <Button variant="secondary" disabled={!page.hasNext}
                onClick={() => setFilters({ ...filters, page: page.page + 1 })}>Вперёд</Button>
            </p>
          )}
        </>
      )}
    </>
  );
}
