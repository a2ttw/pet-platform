import { useState } from 'react';
import { api, auth, endpoints } from '../api';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { connectRealtime } from '../lib/realtime';

type Mode = 'login' | 'register';

export function Auth() {
  const [mode, setMode] = useState<Mode>('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if (mode === 'register') {
      endpoints.register(form.email, form.password, form.name, consent)
        .then(() => setNotice('Подтвердите email по ссылке из письма, затем войдите.'))
        .catch((e: Error) => setError(e.message));
      return;
    }
    endpoints.login(form.email, form.password)
      .then((result) => {
        auth.set({ accessToken: result.accessToken, refreshToken: result.refreshToken });
        void connectRealtime();
        history.pushState(null, '', '/cabinet');
        document.dispatchEvent(new Event('app:navigate'));
        window.scrollTo(0, 0);
      })
      .catch((e: Error) => setError(e.message));
  };

  return (
    <div className="form auth-card">
      <h1>{mode === 'login' ? 'Вход' : 'Регистрация'}</h1>
      {notice && <p className="notice" role="status" aria-live="polite">{notice}</p>}
      {error && <p className="error" role="status" aria-live="polite">{error}</p>}
      <form onSubmit={submit}>
        {mode === 'register' && (
          <Field id="auth-name" label="Имя">
            <input id="auth-name" name="name" autoComplete="name" value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Field>
        )}
        <Field id="auth-email" label="Email">
          <input id="auth-email" name="email" type="email" autoComplete="email" spellCheck={false}
            value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
        </Field>
        <Field id="auth-password" label="Пароль (от 8 символов)">
          <input id="auth-password" name="password" type="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'} spellCheck={false}
            minLength={8} value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })} required />
        </Field>
        {mode === 'register' && (
          <label className="check consent">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
            <span>Согласен на обработку персональных данных в соответствии с{' '}
              <a href="https://www.consultant.ru/document/cons_doc_LAW_61801/" target="_blank" rel="noopener noreferrer">
                ФЗ № 152 «О персональных данных»
              </a>. Подробнее — в разделе «Помощь».</span>
          </label>
        )}
        <Button type="submit" disabled={mode === 'register' && !consent}>
          {mode === 'login' ? 'Войти' : 'Зарегистрироваться'}
        </Button>
      </form>

      {mode === 'login' && (
        <p>
          <Button variant="secondary" onClick={() =>
            api('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email: form.email }) })
              .then(() => setNotice('Проверьте почту: ссылка на восстановление отправлена.'))
              .catch((e: Error) => setError(e.message))
          }>Забыли пароль?</Button>
        </p>
      )}

      <p className="auth-switch">
        {mode === 'login' ? 'Ещё не зарегистрированы? ' : 'Уже есть аккаунт? '}
        <button
          className="link-button"
          type="button"
          onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); setNotice(''); }}
        >
          {mode === 'login' ? 'Зарегистрироваться' : 'Войти'}
        </button>
      </p>
    </div>
  );
}
