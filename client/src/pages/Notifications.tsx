import { useEffect, useRef, useState } from 'react';
import { endpoints, type Notification } from '../api';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Pager } from '../components/Pager';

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
  const [paging, setPaging] = useState({ page: 1, limit: 20, total: 0, pages: 1 });
  const [unreadTotal, setUnreadTotal] = useState(0);

  const loadRef = useRef<(page?: number, limit?: number) => Promise<void>>(async () => undefined);
  const loadUnread = () => endpoints.notifications(true, 1, 1).then((r) => setUnreadTotal(r.total)).catch(() => undefined);
  const load = (page = paging.page, limit = paging.limit, unreadOnly = filter === 'unread'): Promise<void> =>
    endpoints.notifications(unreadOnly, page, limit).then((result): void => {
      if (!result.items.length && result.page > 1 && result.total > 0) {
        void load(result.page - 1, result.limit, unreadOnly);
        return;
      }
      setItems(result.items);
      setPaging({ page: result.page, limit: result.limit, total: result.total, pages: result.pages });
      loadUnread();
    }).catch((e: Error) => setError(e.message));
  loadRef.current = (page, limit) => load(page, limit);

  useEffect(() => { void load(1); }, []);
  useEffect(() => {
    const onRealtime = (event: Event) => {
      const data = (event as CustomEvent<Record<string, unknown>>).detail;
      if (data?.type === 'notification' || data?.type === 'message') void loadRef.current();
    };
    window.addEventListener('app:realtime', onRealtime);
    return () => window.removeEventListener('app:realtime', onRealtime);
  }, []);

  const visible = items;

  return (
    <>
      <h1>Уведомления</h1>
      <p className="card-meta">
        Всего: {paging.total} · Непрочитано: {unreadTotal}. Прочитанные уведомления остаются в списке.
      </p>
      {error && <p className="error" role="status" aria-live="polite">{error}</p>}
      {notice && <p className="notice" role="status">{notice}</p>}

      <div className="cabinet-toolbar">
        <div className="view-switch" aria-label="Фильтр уведомлений">
          <Button variant={filter === 'all' ? 'primary' : 'secondary'} onClick={() => { setFilter('all'); setPaging((p) => ({ ...p, page: 1 })); void load(1, paging.limit, false); }}>Все</Button>
          <Button variant={filter === 'unread' ? 'primary' : 'secondary'} onClick={() => { setFilter('unread'); setPaging((p) => ({ ...p, page: 1 })); void load(1, paging.limit, true); }}>
            Непрочитанные ({unreadTotal})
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
      <Pager
        page={paging.page}
        pages={paging.pages}
        total={paging.total}
        limit={paging.limit}
        label="Страницы уведомлений"
        onPage={(page) => load(page)}
        onLimit={(limit) => load(1, limit)}
      />
    </>
  );
}
