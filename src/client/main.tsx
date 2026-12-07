import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { useRouteHash } from './lib/route';
import './index.css';

const DesignSystem = lazy(() => import('./components/DesignSystem').then((module) => ({ default: module.DesignSystem })));

function Root() {
  const hash = useRouteHash();
  if (hash === '#/design') {
    return (
      <Suspense fallback={null}>
        <DesignSystem />
      </Suspense>
    );
  }
  return <App />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>
);
