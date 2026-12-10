import { useState } from 'react';
import { endpoints } from '../api';
import { Button } from '../components/Button';
import { Field } from '../components/Field';

export function ResetPassword() {
  const token = new URLSearchParams(location.search).get('reset-password') || '';
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  return (
    <div className="form">
      <h1>Восстановление пароля</h1>
      {!token && <p className="error">Ссылка не содержит токена. Запросите новую на странице входа.</p>}
      {message && <p className="notice" role="status" aria-live="polite">{message}</p>}
      {error && <p className="error" role="status" aria-live="polite">{error}</p>}
      {token && (
        <form onSubmit={(event) => {
          event.preventDefault();
          endpoints.resetPassword(token, password)
            .then(() => setMessage('Пароль изменён. Выполните вход.'))
            .catch((e: Error) => setError(e.message));
        }}>
          <Field id="new-password" label="Новый пароль (от 8 символов)">
            <input id="new-password" name="password" type="password" autoComplete="new-password" spellCheck={false}
              minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
          </Field>
          <Button type="submit">Сохранить пароль</Button>
        </form>
      )}
    </div>
  );
}
