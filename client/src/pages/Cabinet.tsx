import { useEffect, useState } from 'react';
import {
  auth, endpoints, type Dictionaries, type Pet,
} from '../api';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Field } from '../components/Field';

export function Cabinet() {
  const [pets, setPets] = useState<Pet[]>([]);
  const [dict, setDict] = useState<Dictionaries | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({ name: '', breedId: '', regionId: '' });
  const [uploads, setUploads] = useState<Record<string, { photo?: File; document?: File; docType?: string; docNumber?: string }>>({});

  const fail = (e: Error) => setError(e.message);
  const loadPets = () => endpoints.pets().then(setPets).catch(fail);

  useEffect(() => {
    if (!auth.session) {
      history.replaceState(null, '', '/login');
      document.dispatchEvent(new Event('app:navigate'));
      return;
    }
    loadPets();
    endpoints.dictionaries().then(setDict).catch(fail);
  }, []);

  const updateUpload = (petId: string, patch: Record<string, unknown>) =>
    setUploads((prev) => ({ ...prev, [petId]: { ...prev[petId], ...patch } }));

  return (
    <>
      <h1>Личный кабинет</h1>
      {error && <p className="error" role="status" aria-live="polite">{error}</p>}
      {notice && <p className="notice" role="status" aria-live="polite">{notice}</p>}

      <Card className="form">
        <h2>Новая карточка питомца</h2>
        <Field id="pet-name" label="Имя">
          <input id="pet-name" name="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </Field>
        <Field id="pet-breed" label="Порода">
          <select id="pet-breed" value={form.breedId} onChange={(e) => setForm({ ...form, breedId: e.target.value })}>
            <option value="">Выберите породу</option>
            {dict?.breeds.map((breed) => <option key={breed.id} value={breed.id}>{breed.species} · {breed.name}</option>)}
          </select>
        </Field>
        <Field id="pet-region" label="Регион">
          <select id="pet-region" value={form.regionId} onChange={(e) => setForm({ ...form, regionId: e.target.value })}>
            <option value="">Не указан</option>
            {dict?.regions.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
          </select>
        </Field>
        <Button disabled={!form.name || !form.breedId} onClick={() => {
          endpoints.createPet({ ...form, sex: 'UNKNOWN' })
            .then(() => { setForm({ name: '', breedId: '', regionId: '' }); return loadPets(); })
            .catch(fail);
        }}>Создать карточку</Button>
      </Card>

      <h2>Мои питомцы</h2>
      {pets.length ? (
        <div className="grid">
          {pets.map((pet) => {
            const up = uploads[pet.id] || {};
            return (
              <Card key={pet.id}>
                <h3>{pet.name}</h3>
                <p className="card-meta">{pet.species} · {pet.breed}</p>
                <p><Badge status={pet.document_status} /> <Badge status={pet.photo_status} /></p>
                <p>
                  <Button variant="secondary" onClick={() => endpoints.publishPet(pet.id)
                    .then(() => { setNotice('Анкета отправлена на модерацию'); return loadPets(); }).catch(fail)}>На модерацию</Button>
                </p>
                <Field id={`photo-${pet.id}`} label="Фотография">
                  <input id={`photo-${pet.id}`} type="file" accept="image/jpeg,image/png"
                    onChange={(e) => updateUpload(pet.id, { photo: e.target.files?.[0] })} />
                </Field>
                <Button variant="secondary" disabled={!up.photo} onClick={() => {
                  if (!up.photo) return;
                  endpoints.uploadFile('photo', up.photo)
                    .then((file) => endpoints.addPhoto(pet.id, file.id, 0, true))
                    .then(() => setNotice('Фотография добавлена')).catch(fail);
                }}>Загрузить фото</Button>

                <Field id={`doc-${pet.id}`} label="Ветеринарный документ">
                  <input id={`doc-${pet.id}`} type="file" accept="application/pdf,image/jpeg,image/png"
                    onChange={(e) => updateUpload(pet.id, { document: e.target.files?.[0] })} />
                </Field>
                <Field id={`doctype-${pet.id}`} label="Тип документа">
                  <select id={`doctype-${pet.id}`} value={up.docType || ''} onChange={(e) => updateUpload(pet.id, { docType: e.target.value })}>
                    <option value="">Выберите тип</option>
                    {dict?.documentTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
                  </select>
                </Field>
                <Field id={`docnum-${pet.id}`} label="Номер документа">
                  <input id={`docnum-${pet.id}`} value={up.docNumber || ''} onChange={(e) => updateUpload(pet.id, { docNumber: e.target.value })} />
                </Field>
                <Button variant="secondary" disabled={!up.document || !up.docType || !up.docNumber} onClick={() => {
                  if (!up.document || !up.docType || !up.docNumber) return;
                  endpoints.uploadFile('document', up.document)
                    .then((file) => endpoints.addDocument(pet.id, { fileId: file.id, docTypeId: up.docType!, docNumber: up.docNumber! }))
                    .then(() => setNotice('Документ добавлен')).catch(fail);
                }}>Загрузить документ</Button>
              </Card>
            );
          })}
        </div>
      ) : <p className="card-meta">Карточек пока нет.</p>}
    </>
  );
}
