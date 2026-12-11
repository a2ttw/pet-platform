import { useState } from 'react';
import { api, auth, endpoints } from '../api';
import { Button } from '../components/Button';
import { Field } from '../components/Field';

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  return (
    <div className="form">
      <h1>Вход</h1>
      {done && <p className="notice" role="status" aria-live="polite">Проверьте почту: ссылка для входа отправлена.</p>}
      {error && <p className="error" role="status" aria-live="polite">{error}</p>}
      <form onSubmit={(event) => {
        event.preventDefault();
        endpoints.login(email, password)
          .then((result) => {
            auth.set({ accessToken: result.accessToken, refreshToken: result.refreshToken });
            history.pushState(null, '', '/cabinet');
            document.dispatchEvent(new Event('app:navigate'));
            window.scrollTo(0, 0);
          })
          .catch((e: Error) => setError(e.message));
      }}>
        <Field id="email" label="Email">
          <input id="email" name="email" type="email" autoComplete="email" spellCheck={false}
            value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        <Field id="password" label="Пароль">
          <input id="password" name="password" type="password" autoComplete="current-password" spellCheck={false}
            value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        <Button type="submit">Войти</Button>
      </form>
      <p>
        <Button variant="secondary" onClick={() =>
          api('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) })
            .then(() => setDone(true))
            .catch((e: Error) => setError(e.message))
        }>Забыли пароль?</Button>
      </p>
    </div>
  );
}
