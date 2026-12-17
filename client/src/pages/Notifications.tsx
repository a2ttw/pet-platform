import { useEffect, useState } from 'react';
import { endpoints, type Notification } from '../api';
import { Button } from '../components/Button';
import { Card } from '../components/Card';

const typeLabels: Record<string, string> = {
  MESSAGE: 'Сообщение',
  COMMENT: 'Комментарий',
  COMPLAINT: 'Жалоба',
  COMPLAINT_RESOLVED: 'Решение по жалобе',
  MODERATION: 'Модерация',
  SYSTEM: 'Система',
};

const formatDate = (value: string) => new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'long', timeStyle: 'short',
}).format(new Date(value));

export function Notifications() {
  const [items, setItems] = useState<Notification[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = () => endpoints.notifications().then((all) => {
    // Стабильный порядок по дате: прочитанные не «исчезают» и не прыгают в конец.
    setItems([...all].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
  }).catch((e: Error) => setError(e.message));
  useEffect(() => { load(); }, []);
  useEffect(() => {
    const onRealtime = (event: Event) => {
      const data = (event as CustomEvent<Record<string, unknown>>).detail;
      if (data?.type === 'notification' || data?.type === 'message') load();
    };
    window.addEventListener('app:realtime', onRealtime);
    return () => window.removeEventListener('app:realtime', onRealtime);
  }, []);

  const unreadCount = items.filter((item) => !item.is_read).length;
  const visible = filter === 'all' ? items : items.filter((item) => !item.is_read);

  return (
    <>
      <h1>Уведомления</h1>
      <p className="card-meta">
        Всего: {items.length} · Непрочитано: {unreadCount}. Прочитанные уведомления остаются в списке.
      </p>
      {error && <p className="error" role="status" aria-live="polite">{error}</p>}
      {notice && <p className="notice" role="status">{notice}</p>}

      <div className="cabinet-toolbar">
        <div className="view-switch" aria-label="Фильтр уведомлений">
          <Button variant={filter === 'all' ? 'primary' : 'secondary'} onClick={() => setFilter('all')}>Все</Button>
          <Button variant={filter === 'unread' ? 'primary' : 'secondary'} onClick={() => setFilter('unread')}>
            Непрочитанные ({unreadCount})
          </Button>
        </div>
        <Button variant="secondary" onClick={() => endpoints.readAllNotifications().then(() => { setNotice('Все уведомления отмечены прочитанными.'); return load(); }).catch((e: Error) => setError(e.message))}>
          Прочитать все
        </Button>
      </div>

      {visible.length ? (
        <Card className="notification-list">
          {visible.map((item) => (
            <article key={item.id} className={`notification-row${item.is_read ? ' read' : ''}`}>
              <div className="notification-mark" aria-hidden="true">{item.is_read ? '✓' : '•'}</div>
              <div className="notification-body">
                <h3>{item.title}</h3>
                <p>{item.text}</p>
                <p className="card-meta">
                  {typeLabels[item.type] || item.type}
                  {item.link ? ` · ${item.link}` : ''}
                </p>
              </div>
              <div className="notification-side">
                <time dateTime={item.created_at} className="notification-time">{formatDate(item.created_at)}</time>
                {item.is_read ? (
                  <span className="read-badge">Прочитано</span>
                ) : (
                  <Button variant="secondary" onClick={() => endpoints.readNotification(item.id).then(() => { setNotice('Уведомление прочитано.'); return load(); }).catch((e: Error) => setError(e.message))}>
                    Отметить прочитанным
                  </Button>
                )}
              </div>
            </article>
          ))}
        </Card>
      ) : (
        <Card>
          <p>{filter === 'unread' ? 'Непрочитанных уведомлений нет.' : 'Уведомлений нет.'}</p>
        </Card>
      )}
    </>
  );
}
