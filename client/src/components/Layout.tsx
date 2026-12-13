import { useEffect, useState, type ReactNode } from 'react';
import { api, auth } from '../api';
import { Button } from './Button';
import { Link } from './Link';

export function Layout({ children }: { children: ReactNode }) {
  const [loggedIn, setLoggedIn] = useState(!!auth.session);
  useEffect(() => {
    const handler = () => setLoggedIn(!!auth.session);
    document.addEventListener('app:navigate', handler);
    return () => document.removeEventListener('app:navigate', handler);
  }, []);

  const logout = async () => {
    const refreshToken = auth.session?.refreshToken;
    try {
      if (refreshToken) {
        await api('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken }) });
      }
    } catch {
      // локальную сессию всё равно очищаем
    }
    auth.set(null);
    history.pushState(null, '', '/auth');
    document.dispatchEvent(new Event('app:navigate'));
  };

  return (
    <>
      <a className="skip-link" href="#main">Перейти к содержимому</a>
      <header className="site-header">
        <div className="container">
          <Link to="/"><span className="brand">Питомец</span></Link>
          <nav className="nav" aria-label="Основная навигация">
            <Link to="/catalog">Каталог</Link>
            {loggedIn && <Link to="/messages">Сообщения</Link>}
            {loggedIn && <Link to="/notifications">Уведомления</Link>}
            {loggedIn ? <Link to="/cabinet">Личный кабинет</Link> : <Link to="/auth">Вход</Link>}
            <Link to="/help">Помощь</Link>
            {loggedIn && <Button variant="ghost" onClick={logout}>Выйти</Button>}
          </nav>
        </div>
      </header>
      <main id="main" className="container">
        {children}
      </main>
    </>
  );
}
