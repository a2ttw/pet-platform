import { useState } from 'react';
import { endpoints } from '../api';
import { Button } from './Button';
import { Field } from './Field';
import { Modal } from './Modal';

const REASONS = [
  ['INACCURATE_DATA', 'Недостоверные сведения'],
  ['FAKE_DOCUMENT', 'Поддельный документ'],
  ['PHOTO_MISMATCH', 'Фото не соответствует питомцу'],
  ['OFFENSIVE_CONTENT', 'Оскорбительное содержимое'],
  ['SPAM', 'Спам'],
  ['OTHER', 'Другое'],
] as const;

/** Доступна пользователю: жалоба на анкету, комментарий или собеседника. */
export function ComplaintButton({
  targetType,
  targetId,
  label = 'Пожаловаться',
}: {
  targetType: 'LISTING' | 'COMMENT' | 'USER';
  targetId: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>('OTHER');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const submit = () => {
    if (!text.trim()) { setError('Опишите, что именно нарушено'); return; }
    endpoints.createComplaint({ reason, targetType, targetId, text })
      .then(() => {
        setOpen(false);
        setText('');
        setNotice('Жалоба отправлена на рассмотрение.');
      })
      .catch((e: Error) => setError(e.message));
  };

  return (
    <>
      <Button variant="secondary" onClick={() => { setOpen(true); setError(''); }}>{label}</Button>
      {notice && <p className="notice" role="status">{notice}</p>}
      {open && (
        <Modal title="Пожаловаться" onClose={() => setOpen(false)}>
          {error && <p className="error" role="alert">{error}</p>}
          <Field id={`complaint-reason-${targetId}`} label="Причина">
            <select id={`complaint-reason-${targetId}`} value={reason} onChange={(e) => setReason(e.target.value)}>
              {REASONS.map(([value, title]) => <option key={value} value={value}>{title}</option>)}
            </select>
          </Field>
          <Field id={`complaint-text-${targetId}`} label="Что произошло">
            <textarea id={`complaint-text-${targetId}`} value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
          <div className="form-actions">
            <Button onClick={submit}>Отправить жалобу</Button>
            <Button variant="secondary" onClick={() => setOpen(false)}>Отмена</Button>
          </div>
        </Modal>
      )}
    </>
  );
}
