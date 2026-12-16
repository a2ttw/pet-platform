import { useEffect, useState } from 'react';
import { auth, endpoints, type PublicPet } from '../api';
import { Badge } from '../components/Badge';
import { ComplaintButton } from '../components/ComplaintButton';
import { Card } from '../components/Card';
import { breedingLabel } from '../lib/status';

const date = (value: string | null) => value
  ? new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long' }).format(new Date(value))
  : 'не указана';

export function PetPage({ id }: { id: string }) {
  const [pet, setPet] = useState<PublicPet | null>(null);
  const [error, setError] = useState('');
  const [activePhoto, setActivePhoto] = useState(0);

  useEffect(() => {
    endpoints.publicPet(id).then(setPet).catch((e: Error) => setError(e.message));
  }, [id]);

  if (error) return <p className="error" role="status" aria-live="polite">{error}</p>;
  if (!pet) return <p>Загрузка…</p>;
  const photoIndex = pet.photos.length ? Math.min(activePhoto, pet.photos.length - 1) : 0;

  return (
    <Card>
      <h1>{pet.name}</h1>
      <p className="card-meta">{pet.species} · {pet.breed} · {pet.region || 'регион не указан'}</p>
      {auth.session && pet.listing_id && (
        <ComplaintButton targetType="LISTING" targetId={pet.listing_id} label="Пожаловаться на анкету" />
      )}

      <div className="detail-grid">
        <div className="detail-photos">
          {pet.photos.length ? (
            <>
              <img className="modal-main-photo" src={`/api/v1/files/${pet.photos[photoIndex].id}/content`}
                alt={`${pet.name}, фото ${photoIndex + 1} из ${pet.photos.length}`} width={600} height={450} />
              {pet.photos.length > 1 && (
                <div className="photo-thumbs" aria-label="Фотографии питомца">
                  {pet.photos.map((photo, index) => (
                    <button key={photo.id} type="button"
                      className={index === photoIndex ? 'thumb active' : 'thumb'}
                      onClick={() => setActivePhoto(index)}
                      aria-label={`Показать фото ${index + 1}`}
                      aria-current={index === photoIndex}>
                      <img src={`/api/v1/files/${photo.id}/content`} alt="" width={80} height={60} loading="lazy" />
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="photo-empty">
              <span aria-hidden="true">Φ</span>
              <strong>Фотографий пока нет</strong>
              <small>Владелец ещё не загрузил фотографии питомца</small>
            </div>
          )}
        </div>

        <div className="detail-info">
          <h2>Характеристики</h2>
          <dl className="facts">
            <div><dt>Кличка / имя</dt><dd>{pet.name}</dd></div>
            <div><dt>Пол</dt><dd>{pet.sex === 'MALE' ? 'Мужской' : pet.sex === 'FEMALE' ? 'Женский' : 'Не указан'}</dd></div>
            <div><dt>Дата рождения</dt><dd>{date(pet.birth_date)}</dd></div>
            <div><dt>Вес</dt><dd>{pet.weight_kg ? `${pet.weight_kg} кг` : '—'}</dd></div>
            <div><dt>Окрас</dt><dd>{pet.color || '—'}</dd></div>
            <div><dt>Микрочип</dt><dd>{pet.microchip_number || '—'}</dd></div>
            <div><dt>Родословная</dt><dd>{pet.pedigree_number || '—'}</dd></div>
            {pet.title && <div><dt>Титул / звание</dt><dd>{pet.title}</dd></div>}
            <div><dt>Награды</dt><dd>{pet.awards || '—'}</dd></div>
            <div><dt>Состояние здоровья</dt><dd>{pet.health_notes || '—'}</dd></div>
            <div><dt>Темперамент</dt><dd>{pet.temperament || '—'}</dd></div>
            <div><dt>Племенной статус</dt><dd>{breedingLabel(pet.breeding_status)}</dd></div>
            <div><dt>Место рождения</dt><dd>{pet.birth_place || '—'}</dd></div>
            <div><dt>Заводчик</dt><dd>{pet.breeder_name || '—'}</dd></div>
            <div><dt>Прививки / стерилизация / дрессировка</dt>
              <dd>{[pet.is_vaccinated && 'прививки', pet.is_sterilized && 'стерилизация', pet.is_trained && 'дрессировка'].filter(Boolean).join(', ') || '—'}</dd>
            </div>
          </dl>
          {pet.description && <p>{pet.description}</p>}

          <h2>Достоверность сведений</h2>
          <dl className="status-list">
            <div><dt>Фотографии</dt><dd>{pet.has_photo ? 'Загружены' : 'Не загружены'}</dd></div>
            <div><dt>Ветеринарные документы</dt><dd>{pet.has_documents ? 'Загружены' : 'Не загружены'}</dd></div>
            <div><dt>Модерация анкеты</dt><dd><Badge status={pet.moderation_status} /></dd></div>
          </dl>
          <p className="card-meta">Источник проверки: администратор · Дата: {date(pet.checked_at)}</p>

          <h2>Документы</h2>
          {pet.documents.length ? (
            <ul>
              {pet.documents.map((doc, i) => (
                <li key={i}>
                  <a href={`/api/v1/files/${doc.file_id}/content`} target="_blank" rel="noreferrer">
                    {doc.doc_type} №{doc.doc_number}
                  </a>{' '}
                  <Badge status={doc.status} />
                </li>
              ))}
            </ul>
          ) : <p className="card-meta">{pet.has_documents ? 'Документы загружены, но ещё не подтверждены.' : 'Документы не загружены.'}</p>}

          <h2>Комментарии</h2>
          {pet.comments.length ? (
            <div className="comments">
              {pet.comments.map((item) => (
                <article key={item.id}>
                  <strong>{item.author}</strong>{' '}
                  <span className="card-meta">{new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(item.created_at))}</span>
                  <p>{item.text}</p>
                  {auth.session && <ComplaintButton targetType="COMMENT" targetId={item.id} label="Пожаловаться на комментарий" />}
                </article>
              ))}
            </div>
          ) : <p className="card-meta">Комментариев пока нет.</p>}
        </div>
      </div>
    </Card>
  );
}
