import { useEffect, useState } from 'react';
import { api, auth, endpoints, type Pet } from '../api';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Field } from '../components/Field';

export function Cabinet() {
  const [pets, setPets] = useState<Pet[]>([]);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [breed, setBreed] = useState('');

  useEffect(() => {
    if (!auth.session) {
      history.replaceState(null, '', '/login');
      document.dispatchEvent(new Event('app:navigate'));
      return;
    }
    endpoints.pets().then(setPets).catch((e: Error) => setError(e.message));
  }, []);

  return (
    <>
      <h1>Личный кабинет</h1>
      {error && <p className="error" role="status" aria-live="polite">{error}</p>}
      <Card className="form">
        <h2>Новая карточка питомца</h2>
        <Field id="pet-name" label="Имя">
          <input id="pet-name" name="name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field id="pet-breed" label="Порода (UUID из справочника)">
          <input id="pet-breed" name="breedId" placeholder="например, 00000000-0000-0000-0000-000000000000"
            value={breed} onChange={(e) => setBreed(e.target.value)} />
        </Field>
        <Button onClick={() => {
          endpoints.createPet({ name, breedId: breed, sex: 'UNKNOWN' })
            .then(() => { setName(''); setBreed(''); return endpoints.pets(); })
            .then(setPets)
            .catch((e: Error) => setError(e.message));
        }}>Создать карточку</Button>
      </Card>
      <h2>Мои питомцы</h2>
      {pets.length ? (
        <div className="grid">
          {pets.map((pet) => (
            <Card key={pet.id}>
              <h3>{pet.name}</h3>
              <p className="card-meta">{pet.species} · {pet.breed}</p>
              <p><Badge status={pet.document_status} /> <Badge status={pet.photo_status} /></p>
              <Button variant="secondary" onClick={() =>
                api(`/pets/${pet.id}/publish`, { method: 'POST' })
                  .then(() => setError(''))
                  .catch((e: Error) => setError(e.message))
              }>Отправить на модерацию</Button>
            </Card>
          ))}
        </div>
      ) : <p className="card-meta">Карточек пока нет.</p>}
    </>
  );
}
