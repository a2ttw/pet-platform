import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Layout } from './components/Layout';
import { connectRealtime } from './lib/realtime';
import { NotFound } from './pages/NotFound';

// Разделы грузятся по требованию, а не в начальный бандл.
const Auth = lazy(() => import('./pages/Auth').then((m) => ({ default: m.Auth })));
const Catalog = lazy(() => import('./pages/Catalog').then((m) => ({ default: m.Catalog })));
const Home = lazy(() => import('./pages/Home').then((m) => ({ default: m.Home })));
const Admin = lazy(() => import('./pages/Admin').then((m) => ({ default: m.Admin })));
const Cabinet = lazy(() => import('./pages/Cabinet').then((m) => ({ default: m.Cabinet })));
const Help = lazy(() => import('./pages/Help').then((m) => ({ default: m.Help })));
const Messages = lazy(() => import('./pages/Messages').then((m) => ({ default: m.Messages })));
const Notifications = lazy(() => import('./pages/Notifications').then((m) => ({ default: m.Notifications })));
const PetPage = lazy(() => import('./pages/PetPage').then((m) => ({ default: m.PetPage })));
const ResetPassword = lazy(() => import('./pages/ResetPassword').then((m) => ({ default: m.ResetPassword })));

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

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="form">
          <h2>Не удалось загрузить раздел</h2>
          <p className="card-meta">Обновите страницу — возможно, после деплоя изменилась версия файлов.</p>
          <button className="button" type="button" onClick={() => location.reload()}>Обновить страницу</button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const path = usePath();
  useEffect(() => { void connectRealtime(); }, []);
  return (
    <Layout>
      <ErrorBoundary>
        <Suspense fallback={<p className="card-meta">Загрузка раздела…</p>}>
          <Route path={path} />
        </Suspense>
      </ErrorBoundary>
    </Layout>
  );
}
