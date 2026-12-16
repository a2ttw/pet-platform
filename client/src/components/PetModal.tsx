import { useEffect, useState } from 'react';
import { auth, endpoints, type PublicPet } from '../api';
import { breedingLabel } from '../lib/status';
import { Badge } from './Badge';
import { ComplaintButton } from './ComplaintButton';
import { Button } from './Button';

const date = (value: string | null) => value
  ? new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long' }).format(new Date(value))
  : 'не указана';

export function PetModal({
  pet,
  onClose,
  onComment,
}: {
  pet: PublicPet;
  onClose: () => void;
  onComment: (updated: PublicPet) => void;
}) {
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [activePhoto, setActivePhoto] = useState(0);
  const photoIndex = pet.photos.length ? Math.min(activePhoto, pet.photos.length - 1) : 0;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    if (auth.session) endpoints.me().then((me) => setCurrentUserId(me.id)).catch(() => setCurrentUserId(null));
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  const writeOwner = () => {
    if (!auth.session) {
      history.pushState(null, '', '/auth');
      document.dispatchEvent(new Event('app:navigate'));
      onClose();
      return;
    }
    endpoints.createDialog(pet.owner_id)
      .then((dialog) => {
        onClose();
        history.pushState(null, '', `/messages?dialog=${dialog.id}`);
        document.dispatchEvent(new Event('app:navigate'));
      })
      .catch((e: Error) => setError(e.message));
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="pet-modal-title">
        <button className="modal-close" type="button" onClick={onClose} aria-label="Закрыть анкету">×</button>
        <div className="modal-grid">
          <div className="modal-photos">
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
          <div className="modal-info">
            <h2 id="pet-modal-title">{pet.name}</h2>
            <p className="card-meta">{pet.species} · {pet.breed} · {pet.region || 'регион не указан'}</p>
            <dl className="facts">
              <div><dt>Кличка / имя</dt><dd>{pet.name}</dd></div>
              <div><dt>Пол</dt><dd>{pet.sex === 'MALE' ? 'Мужской' : pet.sex === 'FEMALE' ? 'Женский' : 'Не указан'}</dd></div>
              <div><dt>Дата рождения</dt><dd>{date(pet.birth_date)}</dd></div>
              <div><dt>Вес</dt><dd>{pet.weight_kg ? `${pet.weight_kg} кг` : '—'}</dd></div>
              <div><dt>Окрас</dt><dd>{pet.color || '—'}</dd></div>
              <div><dt>Микрочип</dt><dd>{pet.microchip_number || '—'}</dd></div>
              <div><dt>Родословная</dt><dd>{pet.pedigree_number || '—'}</dd></div>
              {pet.title && <div><dt>Титул / звание</dt><dd>{pet.title}</dd></div>}
              <div><dt>Темперамент</dt><dd>{pet.temperament || '—'}</dd></div>
              <div><dt>Племенной статус</dt><dd>{breedingLabel(pet.breeding_status)}</dd></div>
              <div><dt>Место рождения</dt><dd>{pet.birth_place || '—'}</dd></div>
              <div><dt>Заводчик</dt><dd>{pet.breeder_name || '—'}</dd></div>
              <div><dt>Прививки / стерилизация / дрессировка</dt>
                <dd>{[pet.is_vaccinated && 'прививки', pet.is_sterilized && 'стерилизация', pet.is_trained && 'дрессировка'].filter(Boolean).join(', ') || '—'}</dd>
              </div>
            </dl>
            {pet.description && <p>{pet.description}</p>}

            <h3>Достоверность сведений</h3>
            <dl className="status-list">
              <div><dt>Фотографии</dt><dd>{pet.has_photo ? 'Загружены' : 'Не загружены'}</dd></div>
              <div><dt>Ветеринарные документы</dt><dd>{pet.has_documents ? 'Загружены' : 'Не загружены'}</dd></div>
              <div><dt>Модерация анкеты</dt><dd><Badge status={pet.moderation_status} /></dd></div>
            </dl>
            <p className="card-meta">Источник проверки: администратор · Дата: {date(pet.checked_at)}</p>

            <h3>Документы</h3>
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

            <div className="modal-actions">
              {currentUserId !== pet.owner_id && (
                <Button onClick={writeOwner}>Написать владельцу</Button>
              )}
              {auth.session && pet.listing_id && (
                <ComplaintButton targetType="LISTING" targetId={pet.listing_id} label="Пожаловаться на анкету" />
              )}
            </div>

            <h3>Комментарии</h3>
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
            {auth.session ? (
              <form onSubmit={(event) => {
                event.preventDefault();
                if (!comment.trim()) return;
                endpoints.addComment(pet.id, comment)
                  .then(() => endpoints.publicPet(pet.id))
                  .then((updated) => { onComment(updated); setComment(''); setNotice('Комментарий добавлен.'); })
                  .catch((e: Error) => setError(e.message));
              }}>
                <label htmlFor="comment-text">Ваш комментарий</label>
                <textarea id="comment-text" value={comment} onChange={(e) => setComment(e.target.value)} />
                <Button type="submit">Отправить</Button>
              </form>
            ) : (
              <p className="card-meta">Чтобы оставить комментарий, войдите через вкладку «Вход».</p>
            )}
            {notice && <p className="notice" role="status">{notice}</p>}
            {error && <p className="error" role="status" aria-live="polite">{error}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
