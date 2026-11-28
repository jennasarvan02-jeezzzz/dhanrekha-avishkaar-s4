import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/jetbrains-mono';
import './styles.css';
import { Component, lazy, StrictMode, Suspense } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Pending } from './components/ui/WorkspaceUI';
import { ForensicProvider } from './context/ForensicContext';
import LandingPage from './pages/LandingPage';

const LoginPage = lazy(() => import('./pages/LoginPage'));
const DashboardLayout = lazy(() => import('./components/dashboard/DashboardLayout'));
const UploadPage = lazy(() => import('./pages/UploadPage'));
const OverviewPage = lazy(() => import('./pages/OverviewPage'));
const TransactionsPage = lazy(() => import('./pages/TransactionsPage'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const NetworkPage = lazy(() => import('./pages/NetworkPage'));
const FreezeCulpritPage = lazy(() => import('./pages/FreezeCulpritPage'));
const VerdictPage = lazy(() => import('./pages/VerdictPage'));

class ScreenBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="route-message">
      <section className="panel empty-state">
        <h1>The screen could not open</h1>
        <p>Reload to reconnect to the local workspace.</p>
        <button type="button" className="button button-primary" onClick={() => window.location.reload()}>Reload Screen</button>
      </section>
    </main>;
  }
}

function App() {
  const { pathname } = useLocation();
  return <ScreenBoundary key={pathname.startsWith('/dashboard/') ? '/dashboard' : pathname}>
    <Suspense fallback={<main className="route-message"><Pending>Opening DHANREKHA…</Pending></main>}>
      <Routes>
        <Route index element={<LandingPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="dashboard" element={<DashboardLayout />}>
          <Route index element={<Navigate to="upload" replace />} />
          <Route path="upload" element={<UploadPage />} />
          <Route path="overview" element={<OverviewPage />} />
          <Route path="transactions" element={<TransactionsPage />} />
          <Route path="analytics" element={<AnalyticsPage />} />
          <Route path="network" element={<NetworkPage />} />
          <Route path="freeze" element={<FreezeCulpritPage />} />
          <Route path="verdict" element={<VerdictPage />} />
          <Route path="*" element={<Navigate to="/dashboard/upload" replace />} />
        </Route>
        <Route path="*" element={<main className="route-message">
          <section className="panel empty-state">
            <h1>Page not found</h1><Link className="button button-neutral" to="/">Return to DHANREKHA</Link>
          </section>
        </main>} />
      </Routes>
    </Suspense>
  </ScreenBoundary>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter><ForensicProvider><App /></ForensicProvider></BrowserRouter></StrictMode>,
);
