import { useEffect, useState } from 'react';
import { endpoints, type PublicPet } from '../api';
import { Badge } from '../components/Badge';
import { Card } from '../components/Card';
import { STATUS_LABEL } from '../lib/status';

export function PetPage({ id }: { id: string }) {
  const [pet, setPet] = useState<PublicPet | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    endpoints.publicPet(id).then(setPet).catch((e: Error) => setError(e.message));
  }, [id]);
  if (error) return <p className="error" role="status" aria-live="polite">{error}</p>;
  if (!pet) return <p>Загрузка…</p>;
  return (
    <Card>
      <h1>{pet.name}</h1>
      <p className="card-meta">{pet.species} · {pet.breed}</p>
      {pet.description && <p>{pet.description}</p>}
      <h2>Достоверность сведений</h2>
      <p>
        <Badge status={pet.photo_status} /> <Badge status={pet.document_status} />{' '}
        <Badge status={pet.moderation_status} />
      </p>
      <p className="card-meta">
        Дата проверки: {pet.document_status === 'CONFIRMED' && pet.checked_at
          ? new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long' }).format(new Date(pet.checked_at))
          : 'ожидает подтверждения'}
      </p>
      <h2>Документы</h2>
      {pet.documents.length ? (
        <ul>
          {pet.documents.map((doc, index) => (
            <li key={index}>{doc.doc_type}: {STATUS_LABEL[doc.status] || doc.status}</li>
          ))}
        </ul>
      ) : <p className="card-meta">Подтверждённых документов нет.</p>}
      <h2>Фотографии</h2>
      <div className="grid">
        {pet.photos.map((photo) => (
          <img key={photo.id} className="card-photo" src={`/api/v1/files/${photo.id}/content`}
            alt={pet.name} width={400} height={300} loading="lazy" />
        ))}
      </div>
    </Card>
  );
}
