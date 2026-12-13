import { useEffect, useState } from 'react';
import { endpoints, type CatalogPage, type PublicPet } from '../api';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { CatalogFilters, emptyFilters, type CatalogFilterState } from '../components/CatalogFilters';
import { PetCard } from '../components/PetCard';
import { PetModal } from '../components/PetModal';

export function Catalog({ compact = false }: { compact?: boolean }) {
  const [page, setPage] = useState<CatalogPage | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<PublicPet | null>(null);
  const [filters, setFilters] = useState<CatalogFilterState>(() => {
    const params = new URLSearchParams(location.search);
    return {
      ...emptyFilters,
      q: params.get('q') || '',
      species: params.get('species') || '',
      breedId: params.get('breedId') || '',
      regionId: params.get('regionId') || '',
      sex: params.get('sex') || '',
      ageFrom: params.get('ageFrom') || '',
      ageTo: params.get('ageTo') || '',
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

  const openPet = (petId: string) => {
    endpoints.publicPet(petId).then(setSelected).catch((e: Error) => setError(e.message));
  };

  return (
    <>
      {!compact && <h1>Каталог питомцев</h1>}
      <CatalogFilters filters={filters} onChange={setFilters} />
      {error && <p className="error" role="status" aria-live="polite">{error}</p>}
      {!page && !error && <p>Загрузка…</p>}
      {page && (
        <>
          <p className="card-meta">Найдено: {page.total}</p>
          {page.items.length ? (
            <div className="catalog-grid">
              {page.items.map((item) => (
                <PetCard key={item.listing_id} item={item} onOpen={() => openPet(item.pet_id)} />
              ))}
            </div>
          ) : (
            <Card>
              <p>По этим фильтрам анкет нет. Сбросьте фильтры или загляните позже.</p>
              <Button variant="secondary" onClick={() => setFilters(emptyFilters)}>Сбросить фильтры</Button>
            </Card>
          )}
          {page.total > page.limit && (
            <nav className="pager" aria-label="Страницы каталога">
              <Button variant="secondary" disabled={page.page === 1}
                onClick={() => setFilters({ ...filters, page: page.page - 1 })}>Назад</Button>
              <span className="card-meta">Страница {page.page} из {page.pages}</span>
              <Button variant="secondary" disabled={!page.hasNext}
                onClick={() => setFilters({ ...filters, page: page.page + 1 })}>Вперёд</Button>
            </nav>
          )}
        </>
      )}
      {selected && (
        <PetModal
          pet={selected}
          onClose={() => setSelected(null)}
          onComment={setSelected}
        />
      )}
    </>
  );
}
