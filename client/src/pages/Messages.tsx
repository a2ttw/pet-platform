import { useEffect, useState } from 'react';
import { auth, endpoints, type ChatMessage, type Dialog } from '../api';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Field } from '../components/Field';

export function Messages() {
  const [dialogs, setDialogs] = useState<Dialog[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [participantId, setParticipantId] = useState('');

  const loadDialogs = () => endpoints.dialogs().then(setDialogs).catch((e: Error) => setError(e.message));
  const openDialog = (id: string) => {
    setSelected(id);
    endpoints.messages(id).then(setMessages).then(() => endpoints.markDialogRead(id)).then(loadDialogs)
      .catch((e: Error) => setError(e.message));
  };
  useEffect(() => {
    if (!auth.session) { history.replaceState(null, '', '/auth'); document.dispatchEvent(new Event('app:navigate')); return; }
    loadDialogs();
    const dialogId = new URLSearchParams(location.search).get('dialog');
    if (dialogId) openDialog(dialogId);
  }, []);

  return (
    <>
      <h1>Личные сообщения</h1>
      {error && <p className="error" role="status" aria-live="polite">{error}</p>}
      <Card className="form">
        <h2>Начать диалог</h2>
        <Field id="participant" label="ID собеседника">
          <input id="participant" name="participantId" placeholder="UUID пользователя" value={participantId}
            onChange={(e) => setParticipantId(e.target.value)} />
        </Field>
        <Button onClick={() => endpoints.createDialog(participantId).then((d) => { setParticipantId(''); loadDialogs(); openDialog(d.id); })
          .catch((e: Error) => setError(e.message))}>Создать диалог</Button>
      </Card>
      <div className="grid">
        <Card>
          <h2>Диалоги</h2>
          {dialogs.length ? dialogs.map((dialog) => (
            <p key={dialog.id}>
              <Button variant="secondary" onClick={() => openDialog(dialog.id)}>
                {dialog.interlocutor}{dialog.unread ? ` (${dialog.unread})` : ''}
              </Button>
            </p>
          )) : <p className="card-meta">Диалогов пока нет.</p>}
        </Card>
        <Card>
          <h2>Переписка</h2>
          {!selected && <p className="card-meta">Выберите диалог.</p>}
          {selected && (
            <>
              <div>
                {messages.map((message) => (
                  <p key={message.id}>
                    <strong>{message.sender}:</strong> {message.text}
                  </p>
                ))}
              </div>
              <Field id="message-text" label="Сообщение">
                <textarea id="message-text" value={text} onChange={(e) => setText(e.target.value)} />
              </Field>
              <Button onClick={() => {
                if (!text.trim()) return;
                endpoints.sendMessage(selected, text).then(() => { setText(''); return endpoints.messages(selected); })
                  .then(setMessages).catch((e: Error) => setError(e.message));
              }}>Отправить</Button>
            </>
          )}
        </Card>
      </div>
    </>
  );
}
