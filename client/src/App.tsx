import { useEffect, useState } from 'react';
import { Layout } from './components/Layout';
import {
  About, Admin, Cabinet, Catalog, Help, Home, Login, Messages, NotFound, Notifications,
  PetPage, Register, ResetPassword,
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

function Route({ path }: { path: string }) {
  if (path === '/') return <Home />;
  if (path === '/catalog') return <Catalog />;
  if (path.startsWith('/pet/')) return <PetPage id={path.slice('/pet/'.length)} />;
  if (path === '/login') return <Login />;
  if (path === '/register') return <Register />;
  if (path === '/reset-password') return <ResetPassword />;
  if (path === '/cabinet') return <Cabinet />;
  if (path === '/messages') return <Messages />;
  if (path === '/notifications') return <Notifications />;
  if (path === '/admin') return <Admin />;
  if (path === '/help') return <Help />;
  if (path === '/about') return <About />;
  return <NotFound />;
}

export default function App() {
  const path = usePath();
  return (
    <Layout>
      <Route path={path} />
    </Layout>
  );
}
