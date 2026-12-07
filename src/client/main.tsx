import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { toast } from 'sonner';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { useRouteHash } from './lib/route';
import { initTheme } from './themes';
import './index.css';

const DesignSystem = lazy(() => import('./components/DesignSystem').then((module) => ({ default: module.DesignSystem })));

const DemoBanner = import.meta.env.MODE === 'demo' ? lazy(() => import('./components/DemoBanner')) : null;

function Root() {
  const hash = useRouteHash();
  if (hash === '#/design') {
    return (
      <Suspense fallback={null}>
        <DesignSystem />
      </Suspense>
    );
  }
  return (
    <>
      {DemoBanner && <Suspense fallback={null}><DemoBanner /></Suspense>}
      <App />
    </>
  );
}

const updateServiceWorker = registerSW({
  onNeedRefresh() {
    toast('A new version is ready', {
      duration: Infinity,
      action: { label: 'Reload', onClick: () => void updateServiceWorker(true) },
    });
  },
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;
    setInterval(() => void registration.update(), 60 * 60 * 1000);
  },
});

initTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>
);
