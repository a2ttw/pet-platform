import { useEffect, useState } from 'react';
import { auth, endpoints, type Dictionaries, type Pet, type PublicPet } from '../api';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Field } from '../components/Field';
import { Modal } from '../components/Modal';
import { Pager } from '../components/Pager';
import { PetModal } from '../components/PetModal';

const emptyForm = {
  name: '', breedId: '', regionId: '', sex: 'UNKNOWN', birthDate: '', color: '', weightKg: '',
  heightCm: '', bodyLengthCm: '', sizeCategory: '', coatType: '',
  isVaccinated: false, isSterilized: false, isTrained: false,
  microchipNumber: '', pedigreeNumber: '', title: '', awards: '', healthNotes: '', temperament: '',
  breedingStatus: 'NONE', birthPlace: '', breederName: '', description: '',
};

type FormState = typeof emptyForm;

const toDateInput = (value: string | null | undefined): string => {
  if (!value) return '';
  if (typeof value === 'string') return value.slice(0, 10);
  return '';
};

const petToForm = (pet: Pet): FormState => ({
  name: pet.name,
  breedId: pet.breed_id || '',
  regionId: pet.region_id || '',
  sex: pet.sex,
  birthDate: toDateInput(pet.birth_date),
  color: pet.color || '',
  weightKg: pet.weight_kg || '',
  heightCm: pet.height_cm ? String(pet.height_cm) : '',
  bodyLengthCm: pet.body_length_cm ? String(pet.body_length_cm) : '',
  sizeCategory: pet.size_category || '',
  coatType: pet.coat_type || '',
  isVaccinated: pet.is_vaccinated,
  isSterilized: pet.is_sterilized,
  isTrained: pet.is_trained,
  microchipNumber: pet.microchip_number || '',
  pedigreeNumber: pet.pedigree_number || '',
  title: pet.title || '',
  awards: pet.awards || '',
  healthNotes: pet.health_notes || '',
  temperament: pet.temperament || '',
  breedingStatus: pet.breeding_status || 'NONE',
  birthPlace: pet.birth_place || '',
  breederName: pet.breeder_name || '',
  description: pet.description || '',
});

const listingLabel = (status: string | null) => {
  if (status === 'PUBLISHED') return { text: 'Опубликована', className: 'badge' };
  if (status === 'PENDING' || status === 'DRAFT') return { text: 'На модерации', className: 'badge pending' };
  if (status === 'REJECTED') return { text: 'Отклонена', className: 'badge rejected' };
  return { text: 'Черновик', className: 'badge pending' };
};

export function Cabinet() {
  const [pets, setPets] = useState<Pet[]>([]);
  const [dict, setDict] = useState<Dictionaries | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [view, setView] = useState<'cards' | 'table'>('cards');
  const [selectedPet, setSelectedPet] = useState<PublicPet | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [newPhoto, setNewPhoto] = useState<File | undefined>();
  const [newDoc, setNewDoc] = useState<File | undefined>();
  const [docType, setDocType] = useState('');
  const [docNumber, setDocNumber] = useState('');
  const [editingPhotos, setEditingPhotos] = useState<NonNullable<Pet['photos']>>([]);
  const [editingDocs, setEditingDocs] = useState<NonNullable<Pet['documents']>>([]);
  const [mainPhotoId, setMainPhotoId] = useState('');
  const [fileTokens, setFileTokens] = useState<Record<string, string>>({});
  const [paging, setPaging] = useState({ page: 1, limit: 12, total: 0, pages: 1 });

  const fail = (e: Error) => setError(e.message);
  const loadPets = (page = paging.page, limit = paging.limit): Promise<void> =>
    endpoints.pets(page, limit).then((result): void => {
      if (!result.items.length && result.page > 1 && result.total > 0) {
        void loadPets(result.page - 1, result.limit);
        return;
      }
      setPets(result.items);
      setPaging({ page: result.page, limit: result.limit, total: result.total, pages: result.pages });
    }).catch(fail);

  useEffect(() => {
    if (!auth.session) {
      history.replaceState(null, '', '/auth');
      document.dispatchEvent(new Event('app:navigate'));
      return;
    }
    loadPets();
    endpoints.dictionaries().then(setDict).catch(fail);
  }, []);

  // Фото на модерации не публичны: для <img> владельца нужен одноразовый токен.
  useEffect(() => {
    const ids = new Set<string>();
    pets.forEach((pet) => {
      if (pet.photo_id) ids.add(pet.photo_id);
      pet.photos?.forEach((photo) => ids.add(photo.fileId));
    });
    editingPhotos.forEach((photo) => ids.add(photo.fileId));
    ids.forEach((id) => {
      if (fileTokens[id]) return;
      endpoints.fileViewToken(id)
        .then(({ token }) => setFileTokens((current) => ({ ...current, [id]: token })))
        .catch(() => undefined);
    });
  }, [pets, editingPhotos, fileTokens]);

  const fileUrl = (fileId: string) =>
    `/api/v1/files/${fileId}/content?token=${encodeURIComponent(fileTokens[fileId] || '')}`;

  const update = (part: Partial<FormState>) => setForm((prev) => ({ ...prev, ...part }));

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setNewPhoto(undefined); setNewDoc(undefined); setDocType(''); setDocNumber('');
    setEditingPhotos([]); setEditingDocs([]); setMainPhotoId('');
    setShowForm(true);
    setError(''); setNotice('');
  };

  const openEdit = (pet: Pet) => {
    setEditingId(pet.id);
    setForm(petToForm(pet));
    setNewPhoto(undefined); setNewDoc(undefined); setDocType(''); setDocNumber('');
    setEditingPhotos(pet.photos || []);
    setEditingDocs(pet.documents || []);
    setMainPhotoId(pet.photos?.find((photo) => photo.main)?.id || '');
    setShowForm(true);
    setError(''); setNotice('');
  };

  const openPublic = (petId: string) => {
    endpoints.publicPet(petId).then(setSelectedPet).catch(fail);
  };

  const removePet = (pet: Pet) => {
    if (!window.confirm(`Удалить карточку «${pet.name}»? Сведения сохранятся в архиве.`)) return;
    endpoints.deletePet(pet.id)
      .then(() => { setNotice(`Карточка «${pet.name}» удалена.`); return loadPets(); })
      .catch(fail);
  };

  const chooseMain = (photoId: string) => {
    if (!editingId) return;
    endpoints.setMainPhoto(editingId, photoId)
      .then(() => {
        setMainPhotoId(photoId);
        setEditingPhotos((current) => current.map((photo) => ({ ...photo, main: photo.id === photoId })));
        setNotice('Главное фото обновлено. Карточка отправлена на повторную модерацию.');
        return loadPets();
      })
      .catch(fail);
  };

  const removePhoto = (photoId: string) => {
    if (!editingId || !window.confirm('Удалить фотографию? Карточка пойдёт на повторную модерацию.')) return;
    endpoints.deletePhoto(editingId, photoId)
      .then(() => {
        setEditingPhotos((current) => current.filter((photo) => photo.id !== photoId));
        setNotice('Фотография удалена. Карточка отправлена на повторную модерацию.');
        return loadPets();
      })
      .catch(fail);
  };

  const removeDoc = (docId: string) => {
    if (!editingId || !window.confirm('Удалить документ? Карточка пойдёт на повторную модерацию.')) return;
    endpoints.deleteDocument(editingId, docId)
      .then(() => {
        setEditingDocs((current) => current.filter((doc) => doc.id !== docId));
        setNotice('Документ удалён. Карточка отправлена на повторную модерацию.');
        return loadPets();
      })
      .catch(fail);
  };

  const submit = async () => {
    setError('');
    setNotice('');
    if (newDoc && (!docType || !docNumber)) {
      setError('Для документа укажите тип и номер');
      return;
    }
    const payload: Record<string, unknown> = {
      ...form,
      weightKg: form.weightKg ? Number(form.weightKg) : undefined,
      heightCm: form.heightCm ? Number(form.heightCm) : undefined,
      bodyLengthCm: form.bodyLengthCm ? Number(form.bodyLengthCm) : undefined,
      sizeCategory: form.sizeCategory || undefined,
      breedingStatus: form.breedingStatus,
    };
    const clean = Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== '' && value !== undefined),
    );
    try {
      const pet = editingId
        ? await endpoints.updatePet(editingId, clean)
        : await endpoints.createPet(clean);
      if (newPhoto) {
        const file = await endpoints.uploadFile('photo', newPhoto);
        await endpoints.addPhoto(pet.id, file.id, 0, true);
      }
      if (newDoc && docType && docNumber) {
        const file = await endpoints.uploadFile('document', newDoc);
        await endpoints.addDocument(pet.id, { fileId: file.id, docTypeId: docType, docNumber });
      }
      setShowForm(false);
      setEditingId(null);
      setForm(emptyForm);
      setNewPhoto(undefined); setNewDoc(undefined); setDocType(''); setDocNumber('');
      setNotice(editingId
        ? 'Карточка обновлена и отправлена на повторную модерацию.'
        : 'Карточка создана и отправлена на модерацию.');
      await loadPets();
    } catch (e) {
      fail(e as Error);
    }
  };

  return (
    <>
      <h1>Личный кабинет</h1>
      {error && <p className="error" role="status" aria-live="polite">{error}</p>}
      {notice && <p className="notice" role="status" aria-live="polite">{notice}</p>}

      <div className="cabinet-toolbar">
        <Button onClick={openCreate}>Создать карточку питомца</Button>
        <div className="view-switch" aria-label="Вид списка">
          <Button variant={view === 'cards' ? 'primary' : 'secondary'} onClick={() => setView('cards')}>Карточки</Button>
          <Button variant={view === 'table' ? 'primary' : 'secondary'} onClick={() => setView('table')}>Таблица</Button>
        </div>
      </div>

      {showForm && (
        <Modal
          title={editingId ? 'Редактировать карточку' : 'Новая карточка питомца'}
          onClose={() => setShowForm(false)}
        >
          <Card className="form form-wide cabinet-form">
          {error && <p className="error" role="alert">{error}</p>}
          <p className="card-meta">Обязательны имя, порода и пол. Остальные сведения можно добавить позже.
            {editingId && ' После сохранения анкета снова пойдёт на модерацию.'}</p>
          <div className="cabinet-form-grid">
            <Field id="pet-name" label="Кличка / имя">
              <input id="pet-name" name="name" value={form.name} onChange={(e) => update({ name: e.target.value })} />
            </Field>
            <Field id="pet-sex" label="Пол">
              <select id="pet-sex" name="sex" value={form.sex} onChange={(e) => update({ sex: e.target.value })}>
                <option value="UNKNOWN">Не указан</option>
                <option value="MALE">Мужской</option>
                <option value="FEMALE">Женский</option>
              </select>
            </Field>
            <Field id="pet-breed" label="Порода">
              <select id="pet-breed" name="breedId" value={form.breedId} onChange={(e) => update({ breedId: e.target.value })}>
                <option value="">Выберите породу</option>
                {dict?.breeds.map((breed) => <option key={breed.id} value={breed.id}>{breed.species} · {breed.name}</option>)}
              </select>
            </Field>
            <Field id="pet-birth" label="Дата рождения">
              <input id="pet-birth" type="date" value={form.birthDate} onChange={(e) => update({ birthDate: e.target.value })} />
            </Field>
            <Field id="pet-region" label="Регион">
              <select id="pet-region" value={form.regionId} onChange={(e) => update({ regionId: e.target.value })}>
                <option value="">Не указан</option>
                {dict?.regions.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
              </select>
            </Field>
            <Field id="pet-color" label="Окрас">
              <input id="pet-color" value={form.color} onChange={(e) => update({ color: e.target.value })} />
            </Field>
            <Field id="pet-weight" label="Вес, кг">
              <input id="pet-weight" type="number" min="0" step="0.01" value={form.weightKg} onChange={(e) => update({ weightKg: e.target.value })} />
            </Field>
            <Field id="pet-height" label="Рост, см">
              <input id="pet-height" type="number" min="0" value={form.heightCm} onChange={(e) => update({ heightCm: e.target.value })} />
            </Field>
            <Field id="pet-length" label="Длина тела, см">
              <input id="pet-length" type="number" min="0" value={form.bodyLengthCm} onChange={(e) => update({ bodyLengthCm: e.target.value })} />
            </Field>
            <Field id="pet-size" label="Размер">
              <select id="pet-size" value={form.sizeCategory} onChange={(e) => update({ sizeCategory: e.target.value })}>
                <option value="">Не указан</option>
                <option value="SMALL">Маленький</option>
                <option value="MEDIUM">Средний</option>
                <option value="LARGE">Крупный</option>
              </select>
            </Field>
            <Field id="pet-coat" label="Тип шерсти">
              <input id="pet-coat" value={form.coatType} onChange={(e) => update({ coatType: e.target.value })} />
            </Field>
            <Field id="pet-chip" label="Номер микрочипа">
              <input id="pet-chip" value={form.microchipNumber} onChange={(e) => update({ microchipNumber: e.target.value })} placeholder="15 цифр…" />
            </Field>
            <Field id="pet-pedigree" label="Номер родословной">
              <input id="pet-pedigree" value={form.pedigreeNumber} onChange={(e) => update({ pedigreeNumber: e.target.value })} />
            </Field>
            <Field id="pet-title" label="Титул">
              <input id="pet-title" value={form.title} onChange={(e) => update({ title: e.target.value })} />
            </Field>
            <Field id="pet-temperament" label="Темперамент">
              <input id="pet-temperament" value={form.temperament} onChange={(e) => update({ temperament: e.target.value })} />
            </Field>
            <Field id="pet-breeding" label="Племенной статус">
              <select id="pet-breeding" value={form.breedingStatus} onChange={(e) => update({ breedingStatus: e.target.value })}>
                <option value="NONE">Не указан</option>
                <option value="FOR_BREEDING">Для разведения</option>
                <option value="NOT_FOR_BREEDING">Не для разведения</option>
              </select>
            </Field>
            <Field id="pet-birthplace" label="Место рождения">
              <input id="pet-birthplace" value={form.birthPlace} onChange={(e) => update({ birthPlace: e.target.value })} />
            </Field>
            <Field id="pet-breeder" label="Заводчик">
              <input id="pet-breeder" value={form.breederName} onChange={(e) => update({ breederName: e.target.value })} />
            </Field>
            {editingId && editingPhotos.length > 0 && (
              <div className="main-photo-picker">
                <strong>Главное фото</strong>
                <div className="photo-thumbs">
                  {editingPhotos.map((photo) => (
                    <div key={photo.id} className="media-item">
                      <button type="button"
                        className={photo.id === mainPhotoId ? 'thumb active' : 'thumb'}
                        onClick={() => chooseMain(photo.id)}
                        disabled={photo.id === mainPhotoId}
                        aria-label={photo.id === mainPhotoId ? 'Текущее главное фото' : 'Сделать главным'}>
                        {fileTokens[photo.fileId] && <img src={fileUrl(photo.fileId)} alt="" width={80} height={60} />}
                      </button>
                      <Button variant="danger" onClick={() => removePhoto(photo.id)}>Удалить</Button>
                    </div>
                  ))}
                </div>
                <p className="card-meta">Нажмите на фото, чтобы сделать его главным.</p>
              </div>
            )}
            {editingId && editingDocs.length > 0 && (
              <div className="main-photo-picker">
                <strong>Загруженные документы</strong>
                <div className="media-list">
                  {editingDocs.map((doc) => (
                    <div key={doc.id} className="media-row">
                      <span>{doc.type} №{doc.number} · <span className="badge pending">{doc.status}</span></span>
                      <Button variant="danger" onClick={() => removeDoc(doc.id)}>Удалить</Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <Field id="pet-photo" label={editingId ? 'Добавить фотографию' : 'Фотография (JPEG/PNG, до 10 МБ)'}>
              <input id="pet-photo" type="file" accept="image/jpeg,image/png" onChange={(e) => setNewPhoto(e.target.files?.[0])} />
            </Field>
            <Field id="pet-doc" label={editingId ? 'Добавить документ' : 'Ветеринарный документ (PDF/JPEG/PNG)'}>
              <input id="pet-doc" type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => setNewDoc(e.target.files?.[0])} />
            </Field>
            <Field id="pet-doctype" label="Тип документа">
              <select id="pet-doctype" value={docType} onChange={(e) => setDocType(e.target.value)}>
                <option value="">Выберите тип</option>
                {dict?.documentTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
              </select>
            </Field>
            <Field id="pet-docnumber" label="Номер документа">
              <input id="pet-docnumber" value={docNumber} onChange={(e) => setDocNumber(e.target.value)} />
            </Field>
          </div>
          <div className="check-group">
            <label className="check"><input type="checkbox" checked={form.isVaccinated} onChange={(e) => update({ isVaccinated: e.target.checked })} /> Прививки сделаны</label>
            <label className="check"><input type="checkbox" checked={form.isSterilized} onChange={(e) => update({ isSterilized: e.target.checked })} /> Стерилизован</label>
            <label className="check"><input type="checkbox" checked={form.isTrained} onChange={(e) => update({ isTrained: e.target.checked })} /> Дрессирован</label>
          </div>
          <Field id="pet-health" label="Состояние здоровья">
            <textarea id="pet-health" value={form.healthNotes} onChange={(e) => update({ healthNotes: e.target.value })} />
          </Field>
          <Field id="pet-awards" label="Награды и выставки">
            <textarea id="pet-awards" value={form.awards} onChange={(e) => update({ awards: e.target.value })} />
          </Field>
          <Field id="pet-description" label="Описание">
            <textarea id="pet-description" value={form.description} onChange={(e) => update({ description: e.target.value })} />
          </Field>
          <div className="form-actions">
            <Button disabled={!form.name || (!editingId && !form.breedId)} onClick={submit}>
              {editingId ? 'Сохранить карточку' : 'Создать карточку'}
            </Button>
            <Button variant="secondary" onClick={() => setShowForm(false)}>Отмена</Button>
          </div>
          </Card>
        </Modal>
      )}

      <h2>Мои питомцы</h2>
      {!pets.length ? (
        <p className="card-meta">Карточек пока нет. Нажмите «Создать карточку питомца».</p>
      ) : view === 'cards' ? (
        <div className="pets-card-grid">
          {pets.map((pet) => {
            const status = listingLabel(pet.listing_status);
            return (
              <Card key={pet.id} className="pet-admin-card">
                <div className="pet-admin-photo">
                  {pet.photo_id ? (
                    fileTokens[pet.photo_id]
                      ? <img src={fileUrl(pet.photo_id)} alt={pet.name} width={400} height={300} loading="lazy" />
                      : <div className="photo-empty"><small>Загрузка фото…</small></div>
                  ) : (
                    <div className="photo-empty"><span aria-hidden="true">Φ</span><small>Фото не загружено</small></div>
                  )}
                </div>
                <div className="pet-admin-body">
                  <h3>{pet.name}</h3>
                  <p className="card-meta">{pet.species} · {pet.breed}</p>
                  <p className="card-meta">
                    {pet.color || 'окраска не указана'}{pet.weight_kg ? ` · ${pet.weight_kg} кг` : ''}
                  </p>
                  <p><span className={status.className}>{status.text}</span></p>
                  <p className="card-meta">
                    <span className={pet.has_photo ? 'badge' : 'badge pending'}>{pet.has_photo ? 'Фото есть' : 'Фото нет'}</span>{' '}
                    <span className={pet.has_documents ? 'badge' : 'badge pending'}>{pet.has_documents ? 'Документы есть' : 'Документов нет'}</span>
                  </p>
                  <div className="pet-admin-actions">
                    <Button variant="secondary" onClick={() => openEdit(pet)}>Редактировать</Button>
                    {pet.listing_status !== 'PENDING' && pet.listing_status !== 'PUBLISHED' && (
                      <Button onClick={() => endpoints.publishPet(pet.id).then(() => {
                        setNotice(`Анкета «${pet.name}» отправлена на модерацию.`);
                        return loadPets();
                      }).catch(fail)}>На модерацию</Button>
                    )}
                    {pet.listing_status === 'PUBLISHED' && <Button variant="secondary" onClick={() => openPublic(pet.id)}>Открыть анкету</Button>}
                    <Button variant="danger" onClick={() => removePet(pet)}>Удалить карточку</Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="pets-table-card">
          <table className="table pets-table">
            <thead>
              <tr><th>Питомец</th><th>Вид и порода</th><th>Статус</th><th>Фото</th><th>Документы</th><th>Действия</th></tr>
            </thead>
            <tbody>
              {pets.map((pet) => {
                const status = listingLabel(pet.listing_status);
                return (
                  <tr key={pet.id}>
                    <td><strong>{pet.name}</strong></td>
                    <td>{pet.species} · {pet.breed}</td>
                    <td><span className={status.className}>{status.text}</span></td>
                    <td>{pet.has_photo ? 'Есть' : 'Нет'}</td>
                    <td>{pet.has_documents ? 'Есть' : 'Нет'}</td>
                    <td className="table-actions">
                      <Button variant="secondary" onClick={() => openEdit(pet)}>Редактировать</Button>
                      {pet.listing_status !== 'PENDING' && pet.listing_status !== 'PUBLISHED' && (
                        <Button onClick={() => endpoints.publishPet(pet.id).then(() => {
                          setNotice(`Анкета «${pet.name}» отправлена на модерацию.`);
                          return loadPets();
                        }).catch(fail)}>На модерацию</Button>
                      )}
                      {pet.listing_status === 'PUBLISHED' && <Button variant="secondary" onClick={() => openPublic(pet.id)}>Открыть анкету</Button>}
                      <Button variant="danger" onClick={() => removePet(pet)}>Удалить</Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
      <Pager
        page={paging.page}
        pages={paging.pages}
        total={paging.total}
        limit={paging.limit}
        label="Страницы карточек"
        onPage={(page) => loadPets(page, paging.limit)}
        onLimit={(limit) => loadPets(1, limit)}
      />
      {selectedPet && (
        <PetModal pet={selectedPet} onClose={() => setSelectedPet(null)} onComment={setSelectedPet} />
      )}
    </>
  );
}
