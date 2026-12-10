import { useEffect, useState } from 'react';
import { endpoints, type Notification } from '../api';
import { Button } from '../components/Button';
import { Card } from '../components/Card';

export function Notifications() {
  const [items, setItems] = useState<Notification[]>([]);
  const [error, setError] = useState('');
  const load = () => endpoints.notifications().then(setItems).catch((e: Error) => setError(e.message));
  useEffect(() => { load(); }, []);

  return (
    <>
      <h1>Уведомления</h1>
      {error && <p className="error" role="status" aria-live="polite">{error}</p>}
      <p><Button variant="secondary" onClick={() => endpoints.readAllNotifications().then(load)}>Прочитать все</Button></p>
      {items.length ? (
        <div className="grid">
          {items.map((item) => (
            <Card key={item.id}>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
              <p className="card-meta">{new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(item.created_at))}</p>
              {!item.is_read && <Button variant="secondary" onClick={() => endpoints.readNotification(item.id).then(load)}>Прочитано</Button>}
            </Card>
          ))}
        </div>
      ) : <p className="card-meta">Уведомлений нет.</p>}
    </>
  );
}
