import { useEffect, useState } from 'react';
import {
  api,
  auth,
  endpoints,
  type CatalogPage,
  type Listing,
  type Pet,
  type PublicPet,
} from './api';

const STATUS_LABEL: Record<string, string> = {
  PENDING: 'Ожидает проверки',
  CONFIRMED: 'Подтверждено',
  REJECTED: 'Отклонено',
  PUBLISHED: 'Опубликована',
  DRAFT: 'Черновик',
  VISIBLE: 'Виден',
  HIDDEN: 'Скрыт',
};

export function statusClass(status: string | null): string {
  if (status === 'CONFIRMED' || status === 'PUBLISHED') return 'badge';
  if (status === 'REJECTED' || status === 'HIDDEN') return 'badge rejected';
  return 'badge pending';
}

export function Home() {
  return (
    <>
      <section className="hero">
        <h1>Сведения о питомце — в одном месте</h1>
        <p>
          Ведите цифровую карточку животного, храните фотографии и ветеринарные документы,
          отображайте статусы достоверности и находите других владельцев в каталоге.
        </p>
        <a className="button" href="/catalog" data-link>Открыть каталог</a>
      </section>
      <div className="grid">
        <article className="card">
          <h3>Карточка питомца</h3>
          <p className="card-meta">Характеристики, фото, документы и статусы проверки.</p>
        </article>
        <article className="card">
          <h3>Прозрачные статусы</h3>
          <p className="card-meta">Раздельно: слово владельца, загруженный документ, проверка администратора.</p>
        </article>
        <article className="card">
          <h3>Взаимодействие</h3>
          <p className="card-meta">Комментарии, личные сообщения и жалобы с модерацией.</p>
        </article>
      </div>
    </>
  );
}

export function Catalog() {
  const [page, setPage] = useState<CatalogPage | null>(null);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState(() => {
    const params = new URLSearchParams(location.search);
    return {
      q: params.get('q') || '',
      species: params.get('species') || '',
      regionId: params.get('regionId') || '',
      sex: params.get('sex') || '',
      page: Number(params.get('page') || 1),
    };
  });

  useEffect(() => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value && !(key === 'page' && Number(value) === 1)) params.set(key, String(value));
    });
    history.replaceState(null, '', `${location.pathname}?${params.toString()}`);
    endpoints
      .catalog(params)
      .then(setPage)
      .catch((e: Error) => setError(e.message));
  }, [filters]);

  return (
    <>
      <h1>Каталог питомцев</h1>
      <div className="filters">
        <input
          aria-label="Поиск"
          placeholder="Имя или описание"
          value={filters.q}
          onChange={(e) => setFilters({ ...filters, q: e.target.value, page: 1 })}
        />
        <input
          aria-label="Вид"
          placeholder="Вид (Кошка / Собака)"
          value={filters.species}
          onChange={(e) => setFilters({ ...filters, species: e.target.value, page: 1 })}
        />
        <select value={filters.sex} onChange={(e) => setFilters({ ...filters, sex: e.target.value, page: 1 })}>
          <option value="">Любой пол</option>
          <option value="MALE">Мужской</option>
          <option value="FEMALE">Женский</option>
        </select>
      </div>
      {error && <p className="error" role="status" aria-live="polite">{error}</p>}
      {!page && !error && <p>Загрузка…</p>}
      {page && (
        <>
          <p className="card-meta">Найдено: {page.total}</p>
          <div className="grid">
            {page.items.map((item) => (
              <article className="card" key={item.listing_id}>
                {item.photo_id && (
                  <img className="card-photo" src={`/api/v1/files/${item.photo_id}/content`} alt={item.name} width={400} height={300} loading="lazy" />
                )}
                <h3>
                  <a href={`/pet/${item.pet_id}`} data-link>{item.name}</a>
                </h3>
                <p className="card-meta">
                  {item.species} · {item.breed} · {item.region || 'регион не указан'}
                </p>
              </article>
            ))}
          </div>
          {page.total > page.limit && (
            <p>
              <button
                className="button secondary"
                disabled={page.page === 1}
                onClick={() => setFilters({ ...filters, page: page.page - 1 })}
              >
                Назад
              </button>{' '}
              <span className="card-meta">Страница {page.page}</span>{' '}
              <button
                className="button secondary"
                disabled={page.page * page.limit >= page.total}
                onClick={() => setFilters({ ...filters, page: page.page + 1 })}
              >
                Вперёд
              </button>
            </p>
          )}
        </>
      )}
    </>
  );
}

export function PetPage({ id }: { id: string }) {
  const [pet, setPet] = useState<PublicPet | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    endpoints.publicPet(id).then(setPet).catch((e: Error) => setError(e.message));
  }, [id]);
  if (error) return <p className="error" role="status" aria-live="polite">{error}</p>;
  if (!pet) return <p>Загрузка…</p>;
  return (
    <article className="card">
      <h1>{pet.name}</h1>
      <p className="card-meta">{pet.species} · {pet.breed}</p>
      {pet.description && <p>{pet.description}</p>}
      <h2>Достоверность сведений</h2>
      <p>
        <span className={statusClass(pet.photo_status)}>{STATUS_LABEL[pet.photo_status]}</span>{' '}
        <span className={statusClass(pet.document_status)}>{STATUS_LABEL[pet.document_status]}</span>{' '}
        <span className={statusClass(pet.moderation_status)}>{STATUS_LABEL[pet.moderation_status]}</span>
      </p>
      <p className="card-meta">Дата проверки: {pet.moderation_status === 'CONFIRMED' && pet.document_status === 'CONFIRMED' ? 'подтверждено администратором' : 'ожидает подтверждения'}</p>
      <h2>Документы</h2>
      {pet.documents.length ? (
        <ul>{pet.documents.map((doc, index) => (
          <li key={index}>{doc.doc_type}: {STATUS_LABEL[doc.status] || doc.status}</li>
        ))}</ul>
      ) : <p className="card-meta">Подтверждённых документов нет.</p>}
      <h2>Фотографии</h2>
      <div className="grid">
        {pet.photos.map((photo) => (
          <img key={photo.id} className="card-photo" src={`/api/v1/files/${photo.id}/content`} alt={pet.name} width={400} height={300} loading="lazy" />
        ))}
      </div>
    </article>
  );
}

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  return (
    <div className="form">
      <h1>Вход</h1>
      {done && <p className="notice" role="status" aria-live="polite">Проверьте почту: ссылка для входа/восстановления отправлена.</p>}
      {error && <p className="error" role="status" aria-live="polite">{error}</p>}
      <form onSubmit={(event) => {
        event.preventDefault();
        endpoints.login(email, password)
          .then((result) => { auth.set({ accessToken: result.accessToken, refreshToken: result.refreshToken }); location.assign('/cabinet'); })
          .catch((e: Error) => setError(e.message));
      }}>
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="email" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} required />
        <label htmlFor="password">Пароль</label>
        <input id="password" name="password" type="password" autoComplete="current-password" spellCheck={false} value={password} onChange={(e) => setPassword(e.target.value)} required />
        <button className="button" type="submit">Войти</button>
      </form>
      <p>
        <button className="button secondary" onClick={() =>
          api('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) })
            .then(() => setDone(true))
            .catch((e: Error) => setError(e.message))
        }>Забыли пароль?</button>
      </p>
    </div>
  );
}

export function Register() {
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  return (
    <div className="form">
      <h1>Регистрация</h1>
      {message && <p className="notice" role="status" aria-live="polite">{message}</p>}
      {error && <p className="error" role="status" aria-live="polite">{error}</p>}
      <form onSubmit={(event) => {
        event.preventDefault();
        endpoints.register(form.email, form.password, form.name)
          .then(() => setMessage('Подтвердите email по ссылке из письма, затем выполните вход.'))
          .catch((e: Error) => setError(e.message));
      }}>
        <label htmlFor="reg-name">Имя</label>
        <input id="reg-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        <label htmlFor="reg-email">Email</label>
        <input id="reg-email" name="email" type="email" autoComplete="email" spellCheck={false} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
        <label htmlFor="reg-password">Пароль (от 8 символов)</label>
        <input id="reg-password" name="password" type="password" autoComplete="new-password" spellCheck={false} minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
        <button className="button" type="submit">Зарегистрироваться</button>
      </form>
    </div>
  );
}

export function Cabinet() {
  const [pets, setPets] = useState<Pet[]>([]);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [species, setSpecies] = useState('Кошка');
  const [breed, setBreed] = useState('');

  useEffect(() => {
    if (!auth.session) { location.assign('/login'); return; }
    endpoints.pets().then(setPets).catch((e: Error) => setError(e.message));
  }, []);

  return (
    <>
      <h1>Личный кабинет</h1>
      {error && <p className="error" role="status" aria-live="polite">{error}</p>}
      <section className="card form">
        <h2>Новая карточка питомца</h2>
        <label htmlFor="pet-name">Имя</label>
        <input id="pet-name" value={name} onChange={(e) => setName(e.target.value)} />
        <label htmlFor="pet-species">Вид</label>
        <select id="pet-species" value={species} onChange={(e) => setSpecies(e.target.value)}>
          <option>Кошка</option><option>Собака</option>
        </select>
        <label htmlFor="pet-breed">Порода (ID из справочника)</label>
        <input id="pet-breed" placeholder="UUID породы" value={breed} onChange={(e) => setBreed(e.target.value)} />
        <button className="button" onClick={() => {
          endpoints.createPet({ name, species, breedId: breed, sex: 'UNKNOWN' })
            .then(() => { setName(''); setBreed(''); return endpoints.pets(); })
            .then(setPets)
            .catch((e: Error) => setError(e.message));
        }}>Создать карточку</button>
      </section>
      <h2>Мои питомцы</h2>
      <div className="grid">
        {pets.map((pet) => (
          <article className="card" key={pet.id}>
            <h3>{pet.name}</h3>
            <p className="card-meta">{pet.species} · {pet.breed}</p>
            <p>
              <span className={statusClass(pet.document_status)}>Документы: {pet.document_status}</span>{' '}
              <span className={statusClass(pet.photo_status)}>Фото: {pet.photo_status}</span>
            </p>
            <button className="button secondary" onClick={() =>
              api(`/pets/${pet.id}/publish`, { method: 'POST' }).then(() => alert('Анкета отправлена на модерацию'))
            }>Отправить на модерацию</button>
          </article>
        ))}
      </div>
      {!pets.length && !error && <p className="card-meta">Карточек пока нет.</p>}
    </>
  );
}

export function Admin() {
  const [queue, setQueue] = useState<Listing[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    endpoints.queue().then(setQueue).catch((e: Error) => setError(e.message));
  }, []);
  return (
    <>
      <h1>Панель администратора</h1>
      {error && <p className="error" role="status" aria-live="polite">{error}</p>}
      <h2>Очередь модерации</h2>
      {queue.length ? (
        <table className="table">
          <thead><tr><th>Анкета</th><th>Владелец</th><th>Статус</th><th>Решение</th></tr></thead>
          <tbody>
            {queue.map((item) => (
              <tr key={item.id}>
                <td>{item.title}</td><td>{item.owner}</td><td>{item.status}</td>
                <td>
                  <button className="button" onClick={() => endpoints.moderate(item.id, 'PUBLISHED').then(() => location.reload())}>Опубликовать</button>{' '}
                  <button className="button danger" onClick={() => {
                    if (window.confirm('Отклонить анкету? Владелец получит уведомление.')) {
                      endpoints.moderate(item.id, 'REJECTED', 'Недостоверные сведения').then(() => location.reload());
                    }
                  }}>Отклонить</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="card-meta">Очередь пуста.</p>}
    </>
  );
}

export function Help() {
  return (
    <>
      <h1>Помощь</h1>
      <div className="card">
        <h2>Как пользоваться площадкой</h2>
        <p>Зарегистрируйтесь, подтвердите email, создайте карточку питомца, загрузите фотографии и ветеринарные документы. После проверки администратором анкета появится в публичном каталоге.</p>
        <p>Статусы сведений отображаются раздельно: подтверждено владельцем, документ загружен, подтверждённый документ.</p>
      </div>
    </>
  );
}

export function About() {
  return (
    <>
      <h1>О проекте</h1>
      <div className="card">
        <p>«Питомец» — учебная веб-платформа для ведения цифровых карточек домашних животных, хранения фотографий и ветеринарных документов с прозрачным отображением статусов достоверности.</p>
      </div>
    </>
  );
}

export function NotFound() {
  return <><h1>Страница не найдена</h1><p><a href="/" data-link>На главную</a></p></>;
}
