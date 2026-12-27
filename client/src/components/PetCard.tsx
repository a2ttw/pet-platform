import type { CatalogItem } from '../api';
import { parseRuDate } from '../lib/date';

const ageLabel = (birthDate: string | null): string | null => {
  if (!birthDate) return null;
  const years = Math.floor((Date.now() - parseRuDate(birthDate).getTime()) / (365.25 * 24 * 60 * 60 * 1000));
  if (years < 1) return 'до 1 года';
  return `${years} ${years === 1 ? 'год' : years < 5 ? 'года' : 'лет'}`;
};

export function PetCard({ item, onOpen }: { item: CatalogItem; onOpen: () => void }) {
  const age = ageLabel(item.birth_date);
  return (
    <button type="button" className="card pet-card" onClick={onOpen} aria-label={`Открыть анкету ${item.name}`}>
      <div className="pet-card-photo">
        {item.photo_id ? (
          <img src={`/api/v1/files/${item.photo_id}/content`} alt={item.name} width={400} height={300} loading="lazy" />
        ) : (
          <div className="photo-empty">
            <span aria-hidden="true">Φ</span>
            <small>Фото не загружено</small>
          </div>
        )}
      </div>
      <div className="pet-card-body">
        <h3>{item.name}</h3>
        <p className="card-meta">{item.species} · {item.breed}</p>
        <p className="card-meta">
          {item.region || 'Регион не указан'}
          {age ? ` · ${age}` : ''}
        </p>
      </div>
    </button>
  );
}
