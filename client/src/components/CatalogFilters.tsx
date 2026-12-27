import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { endpoints, type Dictionaries } from '../api';

function FilterField({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="filter-field">
      <label htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}

export interface CatalogFilterState {
  q: string;
  species: string;
  breedId: string;
  regionId: string;
  sex: string;
  ageFrom: string;
  ageTo: string;
  page: number;
  limit: number;
}

export const emptyFilters: CatalogFilterState = {
  q: '', species: '', breedId: '', regionId: '', sex: '', ageFrom: '', ageTo: '', page: 1, limit: 12,
};

export function CatalogFilters({
  filters,
  onChange,
}: {
  filters: CatalogFilterState;
  onChange: (next: CatalogFilterState) => void;
}) {
  const [dict, setDict] = useState<Dictionaries | null>(null);
  useEffect(() => {
    endpoints.dictionaries().then(setDict).catch(() => setDict(null));
  }, []);

  const breeds = useMemo(() => {
    const all = dict?.breeds || [];
    return filters.species ? all.filter((breed) => breed.species === filters.species) : all;
  }, [dict, filters.species]);

  const patch = (part: Partial<CatalogFilterState>) => onChange({ ...filters, ...part, page: 1 });

  return (
    <div className="filters filters-row">
      <FilterField id="filter-q" label="Поиск">
        <input id="filter-q" name="q" type="search" placeholder="Имя или описание…"
          value={filters.q} onChange={(e) => patch({ q: e.target.value })} />
      </FilterField>
      <FilterField id="filter-species" label="Вид">
        <select id="filter-species" name="species" value={filters.species}
          onChange={(e) => patch({ species: e.target.value, breedId: '' })}>
          <option value="">Все виды</option>
          {dict?.species.map((species) => <option key={species.id} value={species.name}>{species.name}</option>)}
        </select>
      </FilterField>
      <FilterField id="filter-breed" label="Порода">
        <select id="filter-breed" name="breedId" value={filters.breedId}
          onChange={(e) => patch({ breedId: e.target.value })}>
          <option value="">Все породы</option>
          {breeds.map((breed) => <option key={breed.id} value={breed.id}>{breed.name}</option>)}
        </select>
      </FilterField>
      <FilterField id="filter-region" label="Регион">
        <select id="filter-region" name="regionId" value={filters.regionId}
          onChange={(e) => patch({ regionId: e.target.value })}>
          <option value="">Все регионы</option>
          {dict?.regions.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
        </select>
      </FilterField>
      <FilterField id="filter-sex" label="Пол">
        <select id="filter-sex" name="sex" value={filters.sex}
          onChange={(e) => patch({ sex: e.target.value })}>
          <option value="">Любой пол</option>
          <option value="MALE">Мужской</option>
          <option value="FEMALE">Женский</option>
        </select>
      </FilterField>
      <FilterField id="filter-age-from" label="Возраст от">
        <input id="filter-age-from" name="ageFrom" type="number" min="0" max="30" placeholder="0…"
          value={filters.ageFrom} onChange={(e) => patch({ ageFrom: e.target.value })} />
      </FilterField>
      <FilterField id="filter-age-to" label="до">
        <input id="filter-age-to" name="ageTo" type="number" min="0" max="30" placeholder="30…"
          value={filters.ageTo} onChange={(e) => patch({ ageTo: e.target.value })} />
      </FilterField>
    </div>
  );
}
