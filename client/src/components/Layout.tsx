import { useEffect, useState, type ReactNode } from 'react';
import { auth } from '../api';
import { Link } from './Link';

export function Layout({ children }: { children: ReactNode }) {
  const [loggedIn, setLoggedIn] = useState(!!auth.session);
  useEffect(() => {
    const handler = () => setLoggedIn(!!auth.session);
    document.addEventListener('app:navigate', handler);
    return () => document.removeEventListener('app:navigate', handler);
  }, []);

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
            {loggedIn ? <Link to="/cabinet">Кабинет</Link> : <Link to="/login">Вход</Link>}
            {!loggedIn && <Link to="/register">Регистрация</Link>}
            <Link to="/help">Помощь</Link>
            <Link to="/about">О проекте</Link>
          </nav>
        </div>
      </header>
      <main id="main" className="container">
        {children}
      </main>
    </>
  );
}
