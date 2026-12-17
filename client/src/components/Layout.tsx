import { useEffect, useState, type ReactNode } from 'react';
import { api, auth, endpoints } from '../api';
import { Button } from './Button';
import { disconnectRealtime } from '../lib/realtime';
import { Link } from './Link';

export function Layout({ children }: { children: ReactNode }) {
  const [loggedIn, setLoggedIn] = useState(!!auth.session);
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    const refresh = () => {
      setLoggedIn(!!auth.session);
      if (auth.session) {
        endpoints.me().then((me) => setIsAdmin(me.role === 'ADMIN' || me.role === 'MODERATOR')).catch(() => setIsAdmin(false));
      } else {
        setIsAdmin(false);
      }
    };
    refresh();
    document.addEventListener('app:navigate', refresh);
    return () => document.removeEventListener('app:navigate', refresh);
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
    disconnectRealtime();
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
            {isAdmin && <Link to="/admin">Модерация</Link>}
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
