import { useEffect, useState } from 'react';
import { auth } from './api';
import {
  About, Admin, Cabinet, Catalog, Help, Home, Login, NotFound, PetPage, Register,
} from './pages';

function usePath() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const onNavigate = () => setPath(location.pathname);
    window.addEventListener('popstate', onNavigate);
    document.addEventListener('app:navigate', onNavigate);
    return () => {
      window.removeEventListener('popstate', onNavigate);
      document.removeEventListener('app:navigate', onNavigate);
    };
  }, []);
  return path;
}

export function Link({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <a
      href={to}
      onClick={(event) => {
        event.preventDefault();
        history.pushState(null, '', to);
        document.dispatchEvent(new Event('app:navigate'));
        window.scrollTo(0, 0);
      }}
    >
      {children}
    </a>
  );
}

function Route({ path }: { path: string }) {
  if (path === '/') return <Home />;
  if (path === '/catalog') return <Catalog />;
  if (path.startsWith('/pet/')) return <PetPage id={path.slice('/pet/'.length)} />;
  if (path === '/login') return <Login />;
  if (path === '/register') return <Register />;
  if (path === '/cabinet') return <Cabinet />;
  if (path === '/admin') return <Admin />;
  if (path === '/help') return <Help />;
  if (path === '/about') return <About />;
  return <NotFound />;
}

export default function App() {
  const path = usePath();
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
            {loggedIn ? <Link to="/cabinet">Кабинет</Link> : <Link to="/login">Вход</Link>}
            {!loggedIn && <Link to="/register">Регистрация</Link>}
            <Link to="/help">Помощь</Link>
            <Link to="/about">О проекте</Link>
          </nav>
        </div>
      </header>
      <main id="main" className="container">
        <Route path={path} />
      </main>
    </>
  );
}
