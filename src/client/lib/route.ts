import { useSyncExternalStore } from 'react';
import type { WorkshopSection } from '../components/WorkshopNavigation';

export interface WorkshopRoute {
  section: WorkshopSection;
  spoolId: string | null;
  locationId: string | null;
}

const SECTIONS: WorkshopSection[] = ['filaments', 'locations', 'printers'];
const ROUTE_EVENT = 'workshop:route';

export function parseRoute(hash: string): WorkshopRoute {
  const [section, id] = hash.replace(/^#\/?/, '').split('/');
  const known = SECTIONS.find((candidate) => candidate === section) ?? 'filaments';
  const item = id ? decodeURIComponent(id) : null;
  return { section: known, spoolId: known === 'filaments' ? item : null, locationId: known === 'locations' ? item : null };
}

export function routeHref(section: WorkshopSection, itemId?: string): string {
  return `#/${section}${itemId ? `/${encodeURIComponent(itemId)}` : ''}`;
}

export function navigate(href: string, options: { replace?: boolean } = {}) {
  if (options.replace) {
    const url = new URL(window.location.href);
    url.hash = href;
    window.history.replaceState(window.history.state, '', url);
    window.dispatchEvent(new Event(ROUTE_EVENT));
  } else {
    window.location.hash = href;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  window.addEventListener(ROUTE_EVENT, onChange);
  return () => {
    window.removeEventListener('hashchange', onChange);
    window.removeEventListener(ROUTE_EVENT, onChange);
  };
}

export function useRouteHash(): string {
  return useSyncExternalStore(subscribe, () => window.location.hash);
}
