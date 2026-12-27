import { useEffect, useState } from 'react';
import {
  endpoints,
  type AdminUser,
  type AuditEntry,
  type Complaint,
  type DictionaryItem,
  type Listing,
  type Pet,
} from '../api';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Field } from '../components/Field';
import { Modal } from '../components/Modal';
import { Pager } from '../components/Pager';
import { formatRuDate } from '../lib/date';
import { AUDIT_ACTION_LABELS, AUDIT_ENTITY_LABELS, STATUS_LABEL, breedingLabel } from '../lib/status';

const formatDate = (value: string | null) => formatRuDate(value);
const SEX_LABELS: Record<string, string> = { MALE: 'Мужской', FEMALE: 'Женский', UNKNOWN: 'Не указан' };
const SIZE_LABELS: Record<string, string> = { SMALL: 'Мелкий', MEDIUM: 'Средний', LARGE: 'Крупный' };
const yesNo = (value: boolean) => value ? 'Да' : 'Нет';

type Tab = 'moderation' | 'verification' | 'complaints' | 'users' | 'dictionaries' | 'audit';

const DICT_TYPES = [
  ['species', 'Виды животных'],
  ['breeds', 'Породы'],
  ['regions', 'Регионы'],
  ['document-types', 'Типы документов'],
  ['complaint-reasons', 'Причины жалоб (фиксированный список)'],
] as const;

const FLAG_FIELDS = [
  ['vaccinationStatus', 'Прививки'],
  ['sterilizationStatus', 'Стерилизация'],
  ['trainingStatus', 'Дрессировка'],
] as const;
const STATUS_VALUES = ['PENDING', 'CONFIRMED', 'REJECTED'];

const REASON_LABELS: Record<string, string> = {
  INACCURATE_DATA: 'Недостоверные сведения',
  FAKE_DOCUMENT: 'Поддельный документ',
  PHOTO_MISMATCH: 'Фото не соответствует питомцу',
  OFFENSIVE_CONTENT: 'Оскорбительное содержимое',
  SPAM: 'Спам',
  OTHER: 'Другое',
};

export function Admin() {
  const [tab, setTab] = useState<Tab>('moderation');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [queue, setQueue] = useState<Listing[]>([]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [queueFlags, setQueueFlags] = useState<Record<string, Record<string, string>>>({});
  const [pets, setPets] = useState<Pet[]>([]);
  const [petId, setPetId] = useState('');
  const [flags, setFlags] = useState<Record<string, string>>({});
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [complaintFilter, setComplaintFilter] = useState<'open' | 'resolved' | 'all'>('open');
  const [complaintForms, setComplaintForms] = useState<Record<string, { decision: string; action: string; resolution: string }>>({});
  const [complaintErrors, setComplaintErrors] = useState<Record<string, string>>({});
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [dictType, setDictType] = useState<string>('species');
  const [dictItems, setDictItems] = useState<DictionaryItem[]>([]);
  const [dictPage, setDictPage] = useState(1);
  const [dictLimit, setDictLimit] = useState(20);
  const [dictName, setDictName] = useState('');
  const [dictSpecies, setDictSpecies] = useState('');
  const [allSpecies, setAllSpecies] = useState<DictionaryItem[]>([]);
  const [media, setMedia] = useState<{ fileId: string; title: string } | null>(null);
  const [fileTokens, setFileTokens] = useState<Record<string, string>>({});
  const [rejecting, setRejecting] = useState<{ id: string; name: string } | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [denied, setDenied] = useState(false);
  const [paging, setPaging] = useState({
    queue: { page: 1, limit: 12, total: 0, pages: 1 },
    complaints: { page: 1, limit: 12, total: 0, pages: 1 },
    users: { page: 1, limit: 20, total: 0, pages: 1 },
    pets: { page: 1, limit: 20, total: 0, pages: 1 },
    audit: { page: 1, limit: 20, total: 0, pages: 1 },
  });

  const flagsFromListing = (item: Listing): Record<string, string> => ({
    vaccinationStatus: item.vaccination_status,
    sterilizationStatus: item.sterilization_status,
    trainingStatus: item.training_status,
  });

  const fail = (e: Error) => setError(e.message);
  const applyPaging = (key: keyof typeof paging, info: { page: number; limit: number; total: number; pages: number }) =>
    setPaging((prev) => ({ ...prev, [key]: info }));

  const isEmptyLastPage = (result: { items: unknown[]; page: number; total: number }) =>
    !result.items.length && result.page > 1 && result.total > 0;

  const loadQueue = (page = paging.queue.page, limit = paging.queue.limit): Promise<void> =>
    endpoints.queue(page, limit).then((result): void => {
      if (isEmptyLastPage(result)) { void loadQueue(result.page - 1, result.limit); return; }
      applyPaging('queue', result);
      setQueue(result.items);
      setQueueFlags(Object.fromEntries(result.items.map((item) => [item.id, flagsFromListing(item)])));
    }).catch(fail);
  const loadPets = (page = paging.pets.page, limit = paging.pets.limit): Promise<void> =>
    endpoints.adminPets(page, limit).then((result): void => {
      if (isEmptyLastPage(result)) { void loadPets(result.page - 1, result.limit); return; }
      applyPaging('pets', result);
      setPets(result.items);
      setPetId((current) => current && result.items.some((item) => item.id === current)
        ? current : (result.items[0]?.id || ''));
    }).catch(fail);
  const loadComplaints = (status: 'open' | 'resolved' | 'all' = complaintFilter,
    page = paging.complaints.page, limit = paging.complaints.limit): Promise<void> =>
    endpoints.complaints(status, page, limit).then((result): void => {
      if (isEmptyLastPage(result)) { void loadComplaints(status, result.page - 1, result.limit); return; }
      applyPaging('complaints', result);
      setComplaints(result.items);
    }).catch(fail);
  const loadUsers = (page = paging.users.page, limit = paging.users.limit): Promise<void> =>
    endpoints.adminUsers(page, limit).then((result): void => {
      if (isEmptyLastPage(result)) { void loadUsers(result.page - 1, result.limit); return; }
      applyPaging('users', result);
      setUsers(result.items);
    }).catch(fail);
  const loadAudit = (page = paging.audit.page, limit = paging.audit.limit): Promise<void> =>
    endpoints.adminAudit(page, limit).then((result): void => {
      if (isEmptyLastPage(result)) { void loadAudit(result.page - 1, result.limit); return; }
      applyPaging('audit', result);
      setAudit(result.items);
    }).catch(fail);
  const loadDict = (type: string) => endpoints.adminDictionary(type).then((items) => {
    setDictItems(items);
    setDictPage((current) => Math.min(current, Math.max(1, Math.ceil(items.length / dictLimit))));
  }).catch(fail);

  useEffect(() => {
    endpoints.me().then((me) => {
      if (!['ADMIN', 'MODERATOR'].includes(me.role)) { setDenied(true); return; }
      loadQueue();
      loadPets();
      endpoints.dictionaries().then((d) => setAllSpecies(d.species)).catch(fail);
    }).catch(fail);
  }, []);

  // Картинки в админке не публичны: для <img src> и новой вкладки нужен одноразовый токен.
  useEffect(() => {
    const ids = new Set<string>();
    queue.forEach((item) => {
      item.photos?.forEach((photo) => ids.add(photo.fileId));
      item.documents?.forEach((doc) => ids.add(doc.fileId));
    });
    if (media) ids.add(media.fileId);
    ids.forEach((id) => {
      if (fileTokens[id]) return;
      endpoints.fileViewToken(id)
        .then(({ token }) => setFileTokens((current) => ({ ...current, [id]: token })))
        .catch(() => undefined);
    });
  }, [queue, media, fileTokens]);

  const fileUrl = (fileId: string) =>
    `/api/v1/files/${fileId}/content?token=${encodeURIComponent(fileTokens[fileId] || '')}`;

  const loadTab = (next: Tab) => {
    setTab(next);
    setError(''); setNotice('');
    if (next === 'moderation') loadQueue(1);
    if (next === 'verification') loadPets(1);
    if (next === 'complaints') loadComplaints(complaintFilter, 1);
    if (next === 'users') loadUsers(1);
    if (next === 'audit') loadAudit(1);
    if (next === 'dictionaries') loadDict(dictType);
  };

  useEffect(() => {
    const pet = pets.find((item) => item.id === petId);
    if (!pet) return;
    setFlags({
      vaccinationStatus: pet.vaccination_status,
      sterilizationStatus: pet.sterilization_status,
      trainingStatus: pet.training_status,
    });
  }, [petId, pets]);

  const saveFlags = () => {
    endpoints.setVerification(petId, flags)
      .then(() => { setNotice('Статусы сохранены.'); loadPets(); loadQueue(); })
      .catch(fail);
  };

  const saveQueueFlags = (listingId: string, petIdValue: string) => {
    endpoints.setVerification(petIdValue, queueFlags[listingId] || {})
      .then(() => { setNotice('Статусы сохранены.'); loadQueue(); loadPets(); })
      .catch(fail);
  };

  const rejectListing = () => {
    if (!rejecting) return;
    if (!rejectReason.trim()) { setError('Укажите причину отклонения анкеты'); return; }
    endpoints.moderate(rejecting.id, 'REJECTED', rejectReason)
      .then(() => {
        setNotice('Анкета отклонена.');
        setRejecting(null);
        setRejectReason('');
        return loadQueue();
      })
      .catch(fail);
  };

  const changeComplaintFilter = (status: 'open' | 'resolved' | 'all') => {
    setComplaintFilter(status);
    setComplaintErrors({});
    loadComplaints(status, 1);
  };

  const resolveComplaint = (id: string) => {
    const form = complaintForms[id] || { decision: 'RESOLVED', action: 'NONE', resolution: '' };
    if (!form.resolution.trim()) {
      setComplaintErrors({ ...complaintErrors, [id]: 'Укажите обоснование решения' });
      return;
    }
    endpoints.resolveComplaint(id, form)
      .then(() => {
        setComplaintErrors(({ [id]: _removed, ...rest }) => rest);
        setNotice('Решение сохранено.');
        loadComplaints();
        loadAudit();
      })
      .catch((e: Error) => setComplaintErrors({ ...complaintErrors, [id]: e.message }));
  };

  const addDictItem = () => {
    const payload: { name: string; speciesId?: string } = { name: dictName };
    if (dictType === 'breeds') payload.speciesId = dictSpecies;
    endpoints.createDictionaryItem(dictType, payload)
      .then(() => { setDictName(''); setDictSpecies(''); return loadDict(dictType); })
      .then(() => setNotice('Запись справочника добавлена.'))
      .catch(fail);
  };

  if (denied) {
    return (
      <>
        <h1>Панель администратора</h1>
        <p className="error" role="status">Раздел доступен только администратору.</p>
        <p>Вернитесь в <a href="/catalog">каталог</a>.</p>
      </>
    );
  }

  return (
    <>
      <h1>Панель администратора</h1>
      <div className="filters">
        {(['moderation', 'verification', 'complaints', 'users', 'dictionaries', 'audit'] as Tab[]).map((item) => (
          <Button key={item} variant={tab === item ? 'primary' : 'secondary'} onClick={() => loadTab(item)}>
            {{ moderation: 'Модерация', verification: 'Достоверность', complaints: 'Жалобы', users: 'Пользователи', dictionaries: 'Справочники', audit: 'Журнал' }[item]}
          </Button>
        ))}
      </div>
      {error && <p className="error" role="status" aria-live="polite">{error}</p>}
      {notice && <p className="notice" role="status" aria-live="polite">{notice}</p>}

      {tab === 'moderation' && (
        <>
          <h2>Анкеты на модерации</h2>
          <p className="card-meta">Раскройте анкету, чтобы проверить фото, документы и все характеристики в одном месте, затем публикуйте или отклоняйте.</p>
          {queue.length ? queue.map((item) => {
            const photos = item.photos || [];
            return (
              <Card key={item.id} className="queue-card">
                <div className="queue-head">
                  {photos[0] && (
                    <button type="button" className="thumb-button" onClick={() => setMedia({ fileId: photos[0].fileId, title: `${item.pet_name} — фото 1` })}>
                      <img src={fileUrl(photos[0].fileId)} alt={item.pet_name} width={120} height={90} />
                    </button>
                  )}
                  <div>
                    <h3>{item.pet_name} · {item.species} · {item.breed}</h3>
                    <p className="card-meta">Владелец: {item.owner} · Статус анкеты: {STATUS_LABEL[item.status] || item.status}</p>
                    <p className="card-meta">Фото: {photos.length ? 'есть' : 'нет'} · Документы: {item.documents?.length ? 'есть' : 'нет'}</p>
                    <p><Badge status={item.moderation_status} /></p>
                    <button type="button"
                      className={`expand-toggle${expanded[item.id] ? ' open' : ''}`}
                      aria-label={expanded[item.id] ? 'Свернуть анкету' : 'Раскрыть анкету'}
                      aria-expanded={!!expanded[item.id]}
                      onClick={() => setExpanded({ ...expanded, [item.id]: !expanded[item.id] })}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
                    </button>
                  </div>
                </div>

                {expanded[item.id] && <div className="queue-details">
                <div className="queue-actions">
                  <div>
                    <strong>Фотографии</strong>
                    {photos.length ? (
                      <div className="photo-thumbs">
                        {photos.map((photo, index) => (
                          <button key={photo.photoId} type="button" className="thumb-button"
                            onClick={() => setMedia({ fileId: photo.fileId, title: `${item.pet_name} — фото ${index + 1}` })}>
                            <img src={fileUrl(photo.fileId)} alt={`${item.pet_name}, фото ${index + 1}`} width={80} height={60} />
                          </button>
                        ))}
                      </div>
                    ) : <p className="card-meta">Фотографий нет.</p>}
                    {photos.map((photo) => (
                      <p key={photo.photoId} className="card-meta">
                        <Button variant="secondary" onClick={() => endpoints.moderatePhoto(photo.photoId, 'CONFIRMED').then(() => { setNotice('Фотография подтверждена.'); return loadQueue(); }).catch(fail)}>Подтвердить фото</Button>{' '}
                        <Button variant="danger" onClick={() => endpoints.moderatePhoto(photo.photoId, 'REJECTED').then(() => { setNotice('Фотография отклонена.'); return loadQueue(); }).catch(fail)}>Отклонить</Button>
                      </p>
                    ))}
                  </div>

                  <div>
                    <strong>Ветеринарные документы</strong>
                    {item.documents?.length ? item.documents.map((doc) => (
                      <p key={doc.id} className="card-meta">
                        <button type="button" className="link-button" onClick={() => setMedia({ fileId: doc.fileId, title: `${doc.type} №${doc.number}` })}>
                          {doc.type} №{doc.number}
                        </button> · <Badge status={doc.status} />{' '}
                        <Button variant="secondary" onClick={() => endpoints.moderateDocument(doc.id, 'CONFIRMED').then(() => { setNotice('Документ подтверждён.'); return loadQueue(); }).catch(fail)}>Подтвердить</Button>{' '}
                        <Button variant="danger" onClick={() => endpoints.moderateDocument(doc.id, 'REJECTED').then(() => { setNotice('Документ отклонён.'); return loadQueue(); }).catch(fail)}>Отклонить</Button>
                      </p>
                    )) : <p className="card-meta">Документов нет.</p>}
                  </div>
                </div>

                <div className="queue-pet-data">
                  <h4>Все сведения о питомце</h4>
                  <dl className="facts">
                    <div><dt>Кличка / имя</dt><dd>{item.pet_name}</dd></div>
                    <div><dt>Вид / порода</dt><dd>{item.species} · {item.breed}</dd></div>
                    <div><dt>Регион</dt><dd>{item.region || '—'}</dd></div>
                    <div><dt>Пол</dt><dd>{SEX_LABELS[item.sex] || item.sex}</dd></div>
                    <div><dt>Дата рождения</dt><dd>{formatDate(item.birth_date)}</dd></div>
                    <div><dt>Вес</dt><dd>{item.weight_kg ? `${item.weight_kg} кг` : '—'}</dd></div>
                    <div><dt>Размер</dt><dd>{item.size_category ? SIZE_LABELS[item.size_category] || item.size_category : '—'}</dd></div>
                    <div><dt>Высота в холке</dt><dd>{item.height_cm ? `${item.height_cm} см` : '—'}</dd></div>
                    <div><dt>Длина тела</dt><dd>{item.body_length_cm ? `${item.body_length_cm} см` : '—'}</dd></div>
                    <div><dt>Тип шерсти</dt><dd>{item.coat_type || '—'}</dd></div>
                    <div><dt>Окрас</dt><dd>{item.color || '—'}</dd></div>
                    <div><dt>Прививки</dt><dd>{yesNo(item.is_vaccinated)}</dd></div>
                    <div><dt>Стерилизация</dt><dd>{yesNo(item.is_sterilized)}</dd></div>
                    <div><dt>Дрессировка</dt><dd>{yesNo(item.is_trained)}</dd></div>
                    <div><dt>Микрочип</dt><dd>{item.microchip_number || '—'}</dd></div>
                    <div><dt>Родословная</dt><dd>{item.pedigree_number || '—'}</dd></div>
                    <div><dt>Титул / звание</dt><dd>{item.title || '—'}</dd></div>
                    <div><dt>Награды</dt><dd>{item.awards || '—'}</dd></div>
                    <div><dt>Темперамент</dt><dd>{item.temperament || '—'}</dd></div>
                    <div><dt>Племенной статус</dt><dd>{breedingLabel(item.breeding_status)}</dd></div>
                    <div><dt>Место рождения</dt><dd>{item.birth_place || '—'}</dd></div>
                    <div><dt>Заводчик</dt><dd>{item.breeder_name || '—'}</dd></div>
                  </dl>
                  {item.description && <p><strong>Описание:</strong> {item.description}</p>}
                  {item.health_notes && <p><strong>Заметки о здоровье:</strong> {item.health_notes}</p>}
                </div>

                <div className="queue-verification">
                  <h4>Достоверность сведений</h4>
                  <div className="form-row">
                    {FLAG_FIELDS.map(([key, label]) => (
                      <Field key={key} id={`qflag-${item.id}-${key}`} label={label}>
                        <select id={`qflag-${item.id}-${key}`} value={queueFlags[item.id]?.[key] || 'PENDING'}
                          onChange={(e) => setQueueFlags({ ...queueFlags, [item.id]: { ...queueFlags[item.id], [key]: e.target.value } })}>
                          {STATUS_VALUES.map((value) => <option key={value} value={value}>{STATUS_LABEL[value]}</option>)}
                        </select>
                      </Field>
                    ))}
                  </div>
                  <Button variant="secondary" onClick={() => saveQueueFlags(item.id, item.pet_id)}>Сохранить статусы</Button>
                </div>

                <div className="queue-publish">
                  <h4>Модерация анкеты</h4>
                  <p className="card-meta">Публикация станет доступна после подтверждения всех характеристик и документов выше.</p>
                  <p>
                    <Button onClick={() => endpoints.moderate(item.id, 'PUBLISHED').then(() => { setNotice('Анкета опубликована.'); return loadQueue(); }).catch(fail)}>Опубликовать</Button>{' '}
                    <Button variant="danger" onClick={() => { setRejecting({ id: item.id, name: item.pet_name }); setRejectReason(''); }}>Отклонить</Button>
                  </p>
                </div>
                </div>}
              </Card>
            );
          }) : <p className="card-meta">Анкет на модерации нет.</p>}
          <Pager
            page={paging.queue.page}
            pages={paging.queue.pages}
            total={paging.queue.total}
            limit={paging.queue.limit}
            label="Страницы очереди модерации"
            onPage={(page) => loadQueue(page)}
            onLimit={(limit) => loadQueue(1, limit)}
          />
        </>
      )}

      {tab === 'verification' && (
        <>
        <Card className="form form-wide">
          <h2>Достоверность сведений</h2>
          <p className="card-meta">Статусы можно менять вручную для любого питомца. Для анкет на модерации те же статусы доступны внутри карточки во вкладке «Модерация».</p>
          <Field id="verify-pet" label="Питомец">
            <select id="verify-pet" value={petId} onChange={(e) => setPetId(e.target.value)}>
              {pets.map((pet) => <option key={pet.id} value={pet.id}>{pet.name} — {pet.owner}</option>)}
            </select>
          </Field>
          {FLAG_FIELDS.map(([key, label]) => (
            <Field key={key} id={`flag-${key}`} label={label}>
              <select id={`flag-${key}`} value={flags[key] || 'PENDING'} onChange={(e) => setFlags({ ...flags, [key]: e.target.value })}>
                {STATUS_VALUES.map((value) => <option key={value} value={value}>{STATUS_LABEL[value]}</option>)}
              </select>
            </Field>
          ))}
          <p className="card-meta">Модерация анкеты: <Badge status={pets.find((p) => p.id === petId)?.moderation_status || null} /> (ставится решением в модерации)</p>
          <Button disabled={!petId} onClick={saveFlags}>Сохранить статусы</Button>
        </Card>
        <Pager
          page={paging.pets.page}
          pages={paging.pets.pages}
          total={paging.pets.total}
          limit={paging.pets.limit}
          label="Страницы карточек"
          onPage={(page) => loadPets(page)}
          onLimit={(limit) => loadPets(1, limit)}
        />
        </>
      )}

      {tab === 'complaints' && (
        <>
          <h2>Жалобы</h2>
          <div className="filters">
            {([['open', 'Невыполненные'], ['resolved', 'Выполненные'], ['all', 'Все']] as const).map(([value, label]) => (
              <Button key={value} variant={complaintFilter === value ? 'primary' : 'secondary'} onClick={() => changeComplaintFilter(value)}>
                {label}
              </Button>
            ))}
          </div>
          {complaints.length ? complaints.map((item) => {
            const form = complaintForms[item.id] || { decision: 'RESOLVED', action: 'NONE', resolution: '' };
            const processed = item.status === 'RESOLVED' || item.status === 'REJECTED';
            return (
              <Card key={item.id} className="complaint-card">
                <h3>{REASON_LABELS[item.reason] || item.reason}</h3>
                <p><strong>Жалобщик:</strong> {item.complainant}</p>
                <p><strong>Цель:</strong> {item.target_label || '—'} · {item.target_subject || '—'}{item.target_status ? ` · ${item.target_status}` : ''}</p>
                <p><strong>Текст жалобы:</strong> {item.text}</p>
                {processed && <p className="card-meta">Жалоба обработана</p>}
                {item.resolution && <p><strong>Решение:</strong> {item.resolution}</p>}
                {processed ? null : <>
                <div className="form-row">
                  <Field id={`decision-${item.id}`} label="Решение">
                    <select id={`decision-${item.id}`} value={form.decision}
                      onChange={(e) => setComplaintForms({ ...complaintForms, [item.id]: { ...form, decision: e.target.value } })}>
                      <option value="RESOLVED">Жалоба обоснована</option>
                      <option value="REJECTED">Отклонить жалобу</option>
                    </select>
                  </Field>
                  <Field id={`action-${item.id}`} label="Действие">
                    <select id={`action-${item.id}`} value={form.action}
                      onChange={(e) => setComplaintForms({ ...complaintForms, [item.id]: { ...form, action: e.target.value } })}>
                      <option value="NONE">Без воздействия</option>
                      <option value="HIDE_LISTING">Скрыть публикацию</option>
                      <option value="HIDE_COMMENT">Скрыть комментарий</option>
                      <option value="BLOCK_USER">Заблокировать пользователя</option>
                    </select>
                  </Field>
                </div>
                <Field id={`resolution-${item.id}`} label="Обоснование решения">
                  <textarea id={`resolution-${item.id}`} value={form.resolution}
                    onChange={(e) => {
                      setComplaintForms({ ...complaintForms, [item.id]: { ...form, resolution: e.target.value } });
                      if (complaintErrors[item.id]) setComplaintErrors(({ [item.id]: _removed, ...rest }) => rest);
                    }} />
                </Field>
                {complaintErrors[item.id] && <p className="error" role="alert">{complaintErrors[item.id]}</p>}
                <Button onClick={() => resolveComplaint(item.id)}>Применить решение</Button>
                </>}
              </Card>
            );
          }) : <p className="card-meta">Жалоб нет.</p>}
          <Pager
            page={paging.complaints.page}
            pages={paging.complaints.pages}
            total={paging.complaints.total}
            limit={paging.complaints.limit}
            label="Страницы жалоб"
            onPage={(page) => loadComplaints(complaintFilter, page)}
            onLimit={(limit) => loadComplaints(complaintFilter, 1, limit)}
          />
        </>
      )}

      {tab === 'users' && (
        <>
        <Card className="pets-table-card">
          <table className="table">
            <thead><tr><th>Имя</th><th>Email</th><th>Роль</th><th>Доступ</th><th>Email подтверждён</th><th>Действие</th></tr></thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>{user.name}</td><td>{user.email}</td><td>{user.role}</td>
                  <td>{user.status === 'ACTIVE' ? 'Активен' : user.status === 'BLOCKED' ? 'Заблокирован' : user.status}</td>
                  <td>{user.email_confirmed_at ? new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short' }).format(new Date(user.email_confirmed_at)) : 'Нет'}</td>
                  <td>
                    {user.blocked
                      ? <Button onClick={() => endpoints.unblockUser(user.id).then(() => { setNotice('Пользователь разблокирован.'); return loadUsers(); }).catch(fail)}>Разблокировать</Button>
                      : <Button variant="danger" onClick={() => {
                        if (window.confirm(`Заблокировать ${user.name}?`)) {
                          endpoints.blockUser(user.id, 'Нарушение правил площадки').then(() => { setNotice('Пользователь заблокирован.'); return loadUsers(); }).catch(fail);
                        }
                      }}>Заблокировать</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Pager
          page={paging.users.page}
          pages={paging.users.pages}
          total={paging.users.total}
          limit={paging.users.limit}
          label="Страницы пользователей"
          onPage={(page) => loadUsers(page)}
          onLimit={(limit) => loadUsers(1, limit)}
        />
        </>
      )}

      {tab === 'dictionaries' && (
        <Card className="form form-wide">
          <h2>Справочники</h2>
          <div className="form-row">
            <Field id="dict-type" label="Справочник">
              <select id="dict-type" value={dictType} onChange={(e) => { setDictType(e.target.value); setDictPage(1); loadDict(e.target.value); }}>
                {DICT_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </Field>
            {dictType !== 'complaint-reasons' && (
              <>
                <Field id="dict-name" label="Новое значение">
                  <input id="dict-name" value={dictName} onChange={(e) => setDictName(e.target.value)} />
                </Field>
                {dictType === 'breeds' && (
                  <Field id="dict-species" label="Вид животного">
                    <select id="dict-species" value={dictSpecies} onChange={(e) => setDictSpecies(e.target.value)}>
                      <option value="">Выберите вид</option>
                      {allSpecies.map((species) => <option key={species.id} value={species.id}>{species.name}</option>)}
                    </select>
                  </Field>
                )}
              </>
            )}
          </div>
          {dictType !== 'complaint-reasons' && (
            <Button disabled={!dictName || (dictType === 'breeds' && !dictSpecies)} onClick={addDictItem}>Добавить</Button>
          )}
          <p className="card-meta">Всего: {dictItems.length}</p>
          <table className="table">
            <thead><tr><th>Название</th><th>Вид</th><th>Используется</th><th>{''}</th></tr></thead>
            <tbody>
              {dictItems.slice((dictPage - 1) * dictLimit, dictPage * dictLimit).map((item) => (
                <tr key={item.id}>
                  <td>{item.name}</td><td>{item.species || '—'}</td><td>{item.usage_count ?? 0}</td>
                  <td>{!item.fixed && <Button variant="danger" onClick={() => endpoints.deleteDictionaryItem(dictType, item.id).then(() => { setNotice('Запись удалена.'); return loadDict(dictType); }).catch(fail)}>Удалить</Button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pager
            page={dictPage}
            pages={Math.max(1, Math.ceil(dictItems.length / dictLimit))}
            total={dictItems.length}
            limit={dictLimit}
            label="Страницы справочника"
            onPage={setDictPage}
            onLimit={(limit) => { setDictLimit(limit); setDictPage(1); }}
          />
        </Card>
      )}

      {tab === 'audit' && (
        <>
        <Card className="pets-table-card">
          <table className="table">
            <thead><tr><th>Дата</th><th>Пользователь</th><th>Действие</th><th>Объект</th></tr></thead>
            <tbody>
              {audit.map((entry) => (
                <tr key={entry.id}>
                  <td>{new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(entry.created_at))}</td>
                  <td>{entry.user}</td>
                  <td>{AUDIT_ACTION_LABELS[entry.action] || entry.action}</td>
                  <td>{AUDIT_ENTITY_LABELS[entry.entity_type] || entry.entity_type}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Pager
          page={paging.audit.page}
          pages={paging.audit.pages}
          total={paging.audit.total}
          limit={paging.audit.limit}
          label="Страницы журнала"
          onPage={(page) => loadAudit(page)}
          onLimit={(limit) => loadAudit(1, limit)}
        />
        </>
      )}

      {rejecting && (
        <Modal title={`Отклонить анкету «${rejecting.name}»`} onClose={() => setRejecting(null)}>
          <Field id="reject-reason" label="Причина отклонения">
            <textarea id="reject-reason" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
          </Field>
          <p className="card-meta">Причина будет показана владельцу в уведомлении.</p>
          <div className="form-actions">
            <Button variant="danger" onClick={rejectListing}>Отклонить</Button>
            <Button variant="secondary" onClick={() => setRejecting(null)}>Отмена</Button>
          </div>
        </Modal>
      )}

      {media && (
        <Modal title={media.title} onClose={() => setMedia(null)}>
          <img className="modal-main-photo" src={fileUrl(media.fileId)} alt={media.title} width={900} height={675} />
          <p><a href={fileUrl(media.fileId)} target="_blank" rel="noreferrer">Открыть файл в новой вкладке</a></p>
        </Modal>
      )}
    </>
  );
}
