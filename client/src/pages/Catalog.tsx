import { useEffect, useRef, useState } from 'react';
import { endpoints, type CatalogPage, type PublicPet } from '../api';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { CatalogFilters, emptyFilters, type CatalogFilterState } from '../components/CatalogFilters';
import { Pager } from '../components/Pager';
import { PetCard } from '../components/PetCard';
import { PetModal } from '../components/PetModal';

const PAGE_SIZES = [12, 20, 24, 48, 50];
const readPage = (raw: string | null) => {
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : 1;
};
const readLimit = (raw: string | null) => {
  const value = Number(raw);
  return PAGE_SIZES.includes(value) ? value : 12;
};

export function Catalog({ compact = false }: { compact?: boolean }) {
  const [page, setPage] = useState<CatalogPage | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<PublicPet | null>(null);
  const requestId = useRef(0);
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
      page: readPage(params.get('page')),
      limit: readLimit(params.get('limit')),
    };
  });

  const goToPage = (nextPage: number) => {
    setFilters({ ...filters, page: nextPage });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const id = ++requestId.current;
    setError('');
    const apiParams = new URLSearchParams();
    const urlParams = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (!value) return;
      if (key === 'page' && Number(value) === 1) return;
      apiParams.set(key, String(value));
      if (key === 'limit' && Number(value) === 12) return;
      urlParams.set(key, String(value));
    });
    history.replaceState(null, '', `${location.pathname}${urlParams.toString() ? `?${urlParams.toString()}` : ''}`);
    endpoints.catalog(apiParams).then((result) => {
      if (id !== requestId.current) return;
      if (result.total > 0 && result.page > result.pages) {
        setFilters((current) => ({ ...current, page: result.pages }));
        return;
      }
      setPage(result);
    }).catch((e: Error) => {
      if (id === requestId.current) setError(e.message);
    });
    return () => { requestId.current += 1; };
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
          <Pager
            page={page.page}
            pages={page.pages}
            total={page.total}
            limit={page.limit}
            label="Страницы каталога"
            onPage={goToPage}
            onLimit={(limit) => setFilters({ ...filters, limit, page: 1 })}
          />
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
