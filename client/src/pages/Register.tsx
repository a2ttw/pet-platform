import { useState } from 'react';
import { endpoints } from '../api';
import { Button } from '../components/Button';
import { Field } from '../components/Field';

export function Register() {
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  return (
    <div className="form">
      <h1>Регистрация</h1>
      {message && <p className="notice" role="status" aria-live="polite">{message}</p>}
      {error && <p className="error" role="status" aria-live="polite">{error}</p>}
      <form onSubmit={(event) => {
        event.preventDefault();
        endpoints.register(form.email, form.password, form.name)
          .then(() => setMessage('Подтвердите email по ссылке из письма, затем выполните вход.'))
          .catch((e: Error) => setError(e.message));
      }}>
        <Field id="reg-name" label="Имя">
          <input id="reg-name" name="name" value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </Field>
        <Field id="reg-email" label="Email">
          <input id="reg-email" name="email" type="email" autoComplete="email" spellCheck={false}
            value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
        </Field>
        <Field id="reg-password" label="Пароль (от 8 символов)">
          <input id="reg-password" name="password" type="password" autoComplete="new-password" spellCheck={false}
            minLength={8} value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })} required />
        </Field>
        <Button type="submit">Зарегистрироваться</Button>
      </form>
    </div>
  );
}
