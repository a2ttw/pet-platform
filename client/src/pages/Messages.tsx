import { useEffect, useState } from 'react';
import { auth, endpoints, type ChatMessage, type Dialog } from '../api';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ComplaintButton } from '../components/ComplaintButton';
import { Field } from '../components/Field';

const time = (value: string) => new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(new Date(value));
const initials = (name: string) => name.slice(0, 1).toUpperCase();

export function Messages() {
  const [dialogs, setDialogs] = useState<Dialog[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [me, setMe] = useState<string | null>(null);
  const [participantId, setParticipantId] = useState('');

  const loadDialogs = () => endpoints.dialogs().then(setDialogs).catch((e: Error) => setError(e.message));
  const openDialog = (id: string) => {
    setSelected(id);
    endpoints.messages(id).then(setMessages).then(() => endpoints.markDialogRead(id)).then(loadDialogs)
      .catch((e: Error) => setError(e.message));
  };

  useEffect(() => {
    if (!auth.session) { history.replaceState(null, '', '/auth'); document.dispatchEvent(new Event('app:navigate')); return; }
    endpoints.me().then((user) => setMe(user.id)).catch(() => undefined);
    loadDialogs();
    const fromQuery = new URLSearchParams(location.search).get('dialog');
    const fromPath = location.pathname.split('/')[2];
    const dialogId = fromQuery || fromPath;
    if (dialogId) openDialog(dialogId);
  }, []);

  const send = () => {
    if (!selected || !text.trim()) return;
    endpoints.sendMessage(selected, text)
      .then(() => { setText(''); return endpoints.messages(selected); })
      .then(setMessages)
      .then(loadDialogs)
      .catch((e: Error) => setError(e.message));
  };

  const active = dialogs.find((dialog) => dialog.id === selected);

  return (
    <>
      <h1>Личные сообщения</h1>
      {error && <p className="error" role="status" aria-live="polite">{error}</p>}
      {notice && <p className="notice" role="status">{notice}</p>}

      <Card className="messenger-start">
        <h2>Начать диалог</h2>
        <p className="card-meta">Если диалог с этим пользователем уже есть, откроется он — дубликатов не создаётся.</p>
        <div className="form-row">
          <Field id="participant" label="ID собеседника">
            <input id="participant" placeholder="UUID пользователя" value={participantId}
              onChange={(e) => setParticipantId(e.target.value)} />
          </Field>
          <Button onClick={() => endpoints.createDialog(participantId)
            .then((dialog) => {
              setParticipantId('');
              setNotice('Диалог открыт.');
              return loadDialogs().then(() => openDialog(dialog.id));
            })
            .catch((e: Error) => setError(e.message))}>Открыть диалог</Button>
        </div>
      </Card>

      <div className="messenger">
        <Card className="chat-list">
          <h2>Чаты</h2>
          {dialogs.length ? dialogs.map((dialog) => (
            <button key={dialog.id} type="button"
              className={`chat-item${dialog.id === selected ? ' active' : ''}`}
              onClick={() => openDialog(dialog.id)}>
              <span className="chat-avatar" aria-hidden="true">{initials(dialog.interlocutor)}</span>
              <span className="chat-item-body">
                <span className="chat-item-top">
                  <strong>{dialog.interlocutor}</strong>
                  {dialog.last_message_at && <small>{time(dialog.last_message_at)}</small>}
                </span>
                <span className="chat-item-preview">{dialog.last_message || 'Начните переписку'}</span>
              </span>
              {!!dialog.unread && <span className="chat-unread">{dialog.unread}</span>}
            </button>
          )) : <p className="card-meta">Диалогов пока нет. Начните диалог выше или напишите владельцу анкеты.</p>}
        </Card>

        <Card className="chat-window">
          {!active && <p className="card-meta">Выберите чат слева.</p>}
          {active && (
            <>
              <div className="chat-header">
                <span className="chat-avatar" aria-hidden="true">{initials(active.interlocutor)}</span>
                <strong>{active.interlocutor}</strong>
                <ComplaintButton targetType="USER" targetId={active.interlocutor_id} label="Пожаловаться" />
              </div>
              <div className="chat-messages" aria-live="polite">
                {messages.map((message) => (
                  <div key={message.id} className={`bubble${message.sender_id === me ? ' mine' : ''}`}>
                    <p>{message.text}</p>
                    <small>{time(message.sent_at)}{message.read_at ? ' · прочитано' : ''}</small>
                  </div>
                ))}
              </div>
              <div className="chat-compose">
                <textarea id="message-text" aria-label="Сообщение" value={text} rows={2}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
                <Button onClick={send} disabled={!text.trim()}>Отправить</Button>
              </div>
            </>
          )}
        </Card>
      </div>
    </>
  );
}
