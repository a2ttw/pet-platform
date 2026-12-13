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
  const emptyForm = {
    name: '', breedId: '', regionId: '', sex: 'UNKNOWN', birthDate: '', color: '', weightKg: '',
    heightCm: '', bodyLengthCm: '', sizeCategory: '', coatType: '',
    isVaccinated: false, isSterilized: false, isTrained: false,
    microchipNumber: '', pedigreeNumber: '', title: '', awards: '', healthNotes: '', temperament: '',
    breedingStatus: 'NONE', birthPlace: '', breederName: '', description: '',
  };
  const [form, setForm] = useState(emptyForm);
  const [uploads, setUploads] = useState<Record<string, { photo?: File; document?: File; docType?: string; docNumber?: string }>>({});

  const fail = (e: Error) => setError(e.message);
  const loadPets = () => endpoints.pets().then(setPets).catch(fail);

  useEffect(() => {
    if (!auth.session) {
      history.replaceState(null, '', '/auth');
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
        <p className="card-meta">Обязательны имя, порода и пол. Остальные сведения можно добавить позже.</p>
        <div className="form-row">
          <Field id="pet-name" label="Имя">
            <input id="pet-name" name="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field id="pet-sex" label="Пол">
            <select id="pet-sex" name="sex" value={form.sex} onChange={(e) => setForm({ ...form, sex: e.target.value })}>
              <option value="UNKNOWN">Не указан</option>
              <option value="MALE">Мужской</option>
              <option value="FEMALE">Женский</option>
            </select>
          </Field>
        </div>
        <Field id="pet-breed" label="Порода">
          <select id="pet-breed" name="breedId" value={form.breedId} onChange={(e) => setForm({ ...form, breedId: e.target.value })}>
            <option value="">Выберите породу</option>
            {dict?.breeds.map((breed) => <option key={breed.id} value={breed.id}>{breed.species} · {breed.name}</option>)}
          </select>
        </Field>
        <div className="form-row">
          <Field id="pet-birth" label="Дата рождения">
            <input id="pet-birth" name="birthDate" type="date" value={form.birthDate} onChange={(e) => setForm({ ...form, birthDate: e.target.value })} />
          </Field>
          <Field id="pet-region" label="Регион">
            <select id="pet-region" name="regionId" value={form.regionId} onChange={(e) => setForm({ ...form, regionId: e.target.value })}>
              <option value="">Не указан</option>
              {dict?.regions.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
            </select>
          </Field>
        </div>

        <h3>Дополнительно</h3>
        <div className="form-row">
          <Field id="pet-color" label="Окрас">
            <input id="pet-color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} />
          </Field>
          <Field id="pet-weight" label="Вес, кг">
            <input id="pet-weight" type="number" min="0" step="0.01" value={form.weightKg} onChange={(e) => setForm({ ...form, weightKg: e.target.value })} />
          </Field>
        </div>
        <div className="form-row">
          <Field id="pet-height" label="Рост, см">
            <input id="pet-height" type="number" min="0" value={form.heightCm} onChange={(e) => setForm({ ...form, heightCm: e.target.value })} />
          </Field>
          <Field id="pet-length" label="Длина тела, см">
            <input id="pet-length" type="number" min="0" value={form.bodyLengthCm} onChange={(e) => setForm({ ...form, bodyLengthCm: e.target.value })} />
          </Field>
        </div>
        <div className="form-row">
          <Field id="pet-size" label="Размер">
            <select id="pet-size" value={form.sizeCategory} onChange={(e) => setForm({ ...form, sizeCategory: e.target.value })}>
              <option value="">Не указан</option>
              <option value="SMALL">Маленький</option>
              <option value="MEDIUM">Средний</option>
              <option value="LARGE">Крупный</option>
            </select>
          </Field>
          <Field id="pet-coat" label="Тип шерсти">
            <input id="pet-coat" value={form.coatType} onChange={(e) => setForm({ ...form, coatType: e.target.value })} />
          </Field>
        </div>

        <h3>Ветеринарные сведения</h3>
        <Field id="pet-chip" label="Номер микрочипа">
          <input id="pet-chip" value={form.microchipNumber} onChange={(e) => setForm({ ...form, microchipNumber: e.target.value })} placeholder="15 цифр…" />
        </Field>
        <label className="check"><input type="checkbox" checked={form.isVaccinated} onChange={(e) => setForm({ ...form, isVaccinated: e.target.checked })} /> Прививки сделаны</label>
        <label className="check"><input type="checkbox" checked={form.isSterilized} onChange={(e) => setForm({ ...form, isSterilized: e.target.checked })} /> Стерилизован</label>
        <label className="check"><input type="checkbox" checked={form.isTrained} onChange={(e) => setForm({ ...form, isTrained: e.target.checked })} /> Дрессирован</label>
        <Field id="pet-health" label="Состояние здоровья">
          <textarea id="pet-health" value={form.healthNotes} onChange={(e) => setForm({ ...form, healthNotes: e.target.value })} />
        </Field>

        <h3>Племенные сведения</h3>
        <div className="form-row">
          <Field id="pet-pedigree" label="Номер родословной">
            <input id="pet-pedigree" value={form.pedigreeNumber} onChange={(e) => setForm({ ...form, pedigreeNumber: e.target.value })} />
          </Field>
          <Field id="pet-title" label="Титул">
            <input id="pet-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </Field>
        </div>
        <div className="form-row">
          <Field id="pet-awards" label="Награды и выставки">
            <textarea id="pet-awards" value={form.awards} onChange={(e) => setForm({ ...form, awards: e.target.value })} />
          </Field>
          <Field id="pet-temperament" label="Темперамент">
            <input id="pet-temperament" value={form.temperament} onChange={(e) => setForm({ ...form, temperament: e.target.value })} />
          </Field>
          <Field id="pet-breeding" label="Племенной статус">
            <select id="pet-breeding" value={form.breedingStatus} onChange={(e) => setForm({ ...form, breedingStatus: e.target.value })}>
              <option value="NONE">Не указан</option>
              <option value="FOR_BREEDING">Для разведения</option>
              <option value="NOT_FOR_BREEDING">Не для разведения</option>
            </select>
          </Field>
        </div>
        <div className="form-row">
          <Field id="pet-birthplace" label="Место рождения">
            <input id="pet-birthplace" value={form.birthPlace} onChange={(e) => setForm({ ...form, birthPlace: e.target.value })} />
          </Field>
          <Field id="pet-breeder" label="Заводчик">
            <input id="pet-breeder" value={form.breederName} onChange={(e) => setForm({ ...form, breederName: e.target.value })} />
          </Field>
        </div>
        <Field id="pet-description" label="Описание">
          <textarea id="pet-description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </Field>
        <Button disabled={!form.name || !form.breedId} onClick={() => {
          const payload = {
            ...form,
            weightKg: form.weightKg ? Number(form.weightKg) : undefined,
            heightCm: form.heightCm ? Number(form.heightCm) : undefined,
            bodyLengthCm: form.bodyLengthCm ? Number(form.bodyLengthCm) : undefined,
            sizeCategory: form.sizeCategory || undefined,
          };
          endpoints.createPet(payload)
            .then(() => { setForm(emptyForm); return loadPets(); })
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
