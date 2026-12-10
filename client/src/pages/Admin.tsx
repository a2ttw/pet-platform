import { useEffect, useState } from 'react';
import {
  endpoints, type AdminUser, type AuditEntry, type Complaint, type DictionaryItem, type Listing, type Pet,
} from '../api';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Field } from '../components/Field';
import { STATUS_LABEL } from '../lib/status';

type Tab = 'queue' | 'verification' | 'complaints' | 'users' | 'dictionaries' | 'audit';
const FLAGS = ['documentStatus', 'photoStatus', 'moderationStatus', 'commentStatus', 'vaccinationStatus', 'sterilizationStatus', 'trainingStatus'];
const STATUS_VALUES = ['PENDING', 'CONFIRMED', 'REJECTED'];
const DICT_TYPES = ['species', 'breeds', 'regions', 'document-types'];

export function Admin() {
  const [tab, setTab] = useState<Tab>('queue');
  const [error, setError] = useState('');
  const [queue, setQueue] = useState<Listing[]>([]);
  const [pets, setPets] = useState<Pet[]>([]);
  const [petId, setPetId] = useState('');
  const [flags, setFlags] = useState<Record<string, string>>({});
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [dictType, setDictType] = useState(DICT_TYPES[0]);
  const [dictItems, setDictItems] = useState<DictionaryItem[]>([]);
  const [dictName, setDictName] = useState('');

  const fail = (e: Error) => setError(e.message);
  const loadQueue = () => endpoints.queue().then(setQueue).catch(fail);

  useEffect(() => { loadQueue(); }, []);

  const loadTab = (next: Tab) => {
    setTab(next);
    setError('');
    if (next === 'queue') loadQueue();
    if (next === 'verification') endpoints.pets().then((items) => { setPets(items); if (items[0]) setPetId(items[0].id); }).catch(fail);
    if (next === 'complaints') endpoints.complaints().then(setComplaints).catch(fail);
    if (next === 'users') endpoints.adminUsers().then(setUsers).catch(fail);
    if (next === 'audit') endpoints.adminAudit().then(setAudit).catch(fail);
    if (next === 'dictionaries') endpoints.adminDictionary(dictType).then(setDictItems).catch(fail);
  };

  return (
    <>
      <h1>Панель администратора</h1>
      <div className="filters">
        {(['queue', 'verification', 'complaints', 'users', 'dictionaries', 'audit'] as Tab[]).map((item) => (
          <Button key={item} variant={tab === item ? 'primary' : 'secondary'} onClick={() => loadTab(item)}>
            {{ queue: 'Очередь', verification: 'Достоверность', complaints: 'Жалобы', users: 'Пользователи', dictionaries: 'Справочники', audit: 'Журнал' }[item]}
          </Button>
        ))}
      </div>
      {error && <p className="error" role="status" aria-live="polite">{error}</p>}

      {tab === 'queue' && (
        <>
          <h2>Очередь модерации</h2>
          {queue.length ? (
            <table className="table">
              <thead><tr><th>Анкета</th><th>Владелец</th><th>Статус</th><th>Решение</th></tr></thead>
              <tbody>
                {queue.map((item) => (
                  <tr key={item.id}>
                    <td>{item.title}</td><td>{item.owner}</td><td>{item.status}</td>
                    <td>
                      <Button onClick={() => endpoints.moderate(item.id, 'PUBLISHED').then(loadQueue).catch(fail)}>Опубликовать</Button>{' '}
                      <Button variant="danger" onClick={() => {
                        if (window.confirm('Отклонить анкету?')) {
                          endpoints.moderate(item.id, 'REJECTED', 'Недостоверные сведения').then(loadQueue).catch(fail);
                        }
                      }}>Отклонить</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="card-meta">Очередь пуста.</p>}
        </>
      )}

      {tab === 'verification' && (
        <Card className="form">
          <h2>Статусы достоверности</h2>
          <Field id="verify-pet" label="Питомец">
            <select id="verify-pet" value={petId} onChange={(e) => setPetId(e.target.value)}>
              {pets.map((pet) => <option key={pet.id} value={pet.id}>{pet.name}</option>)}
            </select>
          </Field>
          {FLAGS.map((flag) => (
            <Field key={flag} id={`flag-${flag}`} label={flag}>
              <select id={`flag-${flag}`} value={flags[flag] || 'PENDING'} onChange={(e) => setFlags({ ...flags, [flag]: e.target.value })}>
                {STATUS_VALUES.map((value) => <option key={value} value={value}>{STATUS_LABEL[value]}</option>)}
              </select>
            </Field>
          ))}
          <Button disabled={!petId} onClick={() => endpoints.setVerification(petId, flags).then(() => setError('')).catch(fail)}>
            Сохранить статусы
          </Button>
        </Card>
      )}

      {tab === 'complaints' && (
        <>
          <h2>Жалобы</h2>
          {complaints.length ? complaints.map((item) => (
            <Card key={item.id}>
              <h3>{item.reason} · {item.status}</h3>
              <p>{item.text}</p>
              <p className="card-meta">От: {item.complainant} · цель: {item.target_type} · {new Intl.DateTimeFormat('ru-RU').format(new Date(item.created_at))}</p>
              <Button onClick={() => endpoints.resolveComplaint(item.id, { decision: 'RESOLVED', action: 'NONE', resolution: 'Жалоба рассмотрена' }).then(() => loadTab('complaints')).catch(fail)}>
                Принять
              </Button>{' '}
              <Button variant="danger" onClick={() => {
                const action = item.target_type === 'LISTING' ? 'HIDE_LISTING' : item.target_type === 'COMMENT' ? 'HIDE_COMMENT' : 'BLOCK_USER';
                if (window.confirm('Применить решение по жалобе?')) {
                  endpoints.resolveComplaint(item.id, { decision: 'RESOLVED', action, resolution: 'Нарушение подтверждено' })
                    .then(() => loadTab('complaints')).catch(fail);
                }
              }}>Нарушение подтверждено</Button>
            </Card>
          )) : <p className="card-meta">Жалоб нет.</p>}
        </>
      )}

      {tab === 'users' && (
        <>
          <h2>Пользователи</h2>
          <table className="table">
            <thead><tr><th>Имя</th><th>Email</th><th>Роль</th><th>Статус</th><th>Действие</th></tr></thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>{user.name}</td><td>{user.email}</td><td>{user.role}</td>
                  <td><Badge status={user.blocked ? 'REJECTED' : 'CONFIRMED'} /></td>
                  <td>
                    {user.blocked
                      ? <Button onClick={() => endpoints.unblockUser(user.id).then(() => loadTab('users')).catch(fail)}>Разблокировать</Button>
                      : <Button variant="danger" onClick={() => {
                        if (window.confirm(`Заблокировать ${user.name}?`)) {
                          endpoints.blockUser(user.id, 'Нарушение правил площадки').then(() => loadTab('users')).catch(fail);
                        }
                      }}>Заблокировать</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {tab === 'dictionaries' && (
        <Card className="form">
          <h2>Справочники</h2>
          <Field id="dict-type" label="Тип">
            <select id="dict-type" value={dictType} onChange={(e) => { setDictType(e.target.value); endpoints.adminDictionary(e.target.value).then(setDictItems).catch(fail); }}>
              {DICT_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
            </select>
          </Field>
          <Field id="dict-name" label="Новое значение">
            <input id="dict-name" value={dictName} onChange={(e) => setDictName(e.target.value)} />
          </Field>
          <Button onClick={() => endpoints.createDictionaryItem(dictType, { name: dictName }).then(() => { setDictName(''); return endpoints.adminDictionary(dictType); }).then(setDictItems).catch(fail)}>
            Добавить
          </Button>
          <ul>
            {dictItems.map((item) => (
              <li key={item.id}>{item.name}{' '}
                <Button variant="secondary" onClick={() => endpoints.deleteDictionaryItem(dictType, item.id).then(() => endpoints.adminDictionary(dictType)).then(setDictItems).catch(fail)}>Удалить</Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {tab === 'audit' && (
        <>
          <h2>Журнал действий</h2>
          <table className="table">
            <thead><tr><th>Дата</th><th>Пользователь</th><th>Действие</th><th>Объект</th></tr></thead>
            <tbody>
              {audit.map((entry) => (
                <tr key={entry.id}>
                  <td>{new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(entry.created_at))}</td>
                  <td>{entry.user}</td><td>{entry.action}</td><td>{entry.entity_type}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  );
}
