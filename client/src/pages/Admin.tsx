import { useEffect, useState } from 'react';
import { endpoints, type Listing } from '../api';
import { Button } from '../components/Button';

export function Admin() {
  const [queue, setQueue] = useState<Listing[]>([]);
  const [error, setError] = useState('');

  const load = () => endpoints.queue().then(setQueue).catch((e: Error) => setError(e.message));
  useEffect(() => { load(); }, []);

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
                <td>{item.title}</td>
                <td>{item.owner}</td>
                <td>{item.status}</td>
                <td>
                  <Button onClick={() => endpoints.moderate(item.id, 'PUBLISHED').then(load).catch((e: Error) => setError(e.message))}>
                    Опубликовать
                  </Button>{' '}
                  <Button variant="danger" onClick={() => {
                    if (window.confirm('Отклонить анкету? Владелец получит уведомление.')) {
                      endpoints.moderate(item.id, 'REJECTED', 'Недостоверные сведения')
                        .then(load).catch((e: Error) => setError(e.message));
                    }
                  }}>Отклонить</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="card-meta">Очередь пуста.</p>}
    </>
  );
}
