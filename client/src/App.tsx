import { useEffect, useState } from 'react';
import { Layout } from './components/Layout';
import { connectRealtime } from './lib/realtime';
import {
  Admin, Auth, Cabinet, Catalog, Help, Home, Messages, NotFound, Notifications,
  PetPage, ResetPassword,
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
  if (new URLSearchParams(location.search).has('reset-password')) return <ResetPassword />;
  if (path === '/') return <Home />;
  if (path === '/catalog') return <Catalog />;
  if (path.startsWith('/pet/')) return <PetPage id={path.slice('/pet/'.length)} />;
  if (path === '/auth' || path === '/login' || path === '/register') return <Auth />;
  if (path === '/reset-password') return <ResetPassword />;
  if (path === '/cabinet') return <Cabinet />;
  if (path === '/messages') return <Messages />;
  if (path === '/notifications') return <Notifications />;
  if (path === '/admin') return <Admin />;
  if (path === '/help') return <Help />;
  return <NotFound />;
}

export default function App() {
  const path = usePath();
  useEffect(() => { void connectRealtime(); }, []);
  return (
    <Layout>
      <Route path={path} />
    </Layout>
  );
}
