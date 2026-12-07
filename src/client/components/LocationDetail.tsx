import { ArrowLeft, MapPin, Plus, QrCode } from 'lucide-react';
import { useState } from 'react';
import { buildLocationTree, flattenLocationTree, type StorageLocation } from '../../shared/locations';
import type { Filament } from '../../shared/types';
import { formatWeight, isLowStock } from '../lib/format';
import { routeHref } from '../lib/route';
import { LocationQrModal } from './LocationQrModal';

interface LocationDetailProps {
  locationId: string;
  locations: StorageLocation[];
  spools: Filament[];
  onAddHere: (locationId: string) => void;
}

export function LocationDetail({ locationId, locations, spools, onAddHere }: LocationDetailProps) {
  const [showQr, setShowQr] = useState(false);
  const nodes = flattenLocationTree(buildLocationTree(locations));
  const node = nodes.find((entry) => entry.id === locationId);

  if (!node) {
    return (
      <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        That storage location isn’t saved anymore. <a className="font-semibold underline" href={routeHref('locations')}>Show all locations</a>
      </p>
    );
  }

  const inside = new Set(flattenLocationTree([node]).map((entry) => entry.id));
  const here = spools.filter((spool) => spool.locationId && inside.has(spool.locationId));
  const count = here.reduce((sum, spool) => sum + spool.quantity, 0);

  return (
    <div className="grid gap-4">
      <a href={routeHref('locations')} className="inline-flex min-h-11 w-fit items-center gap-2 text-sm font-medium text-zinc-700 hover:text-zinc-950">
        <ArrowLeft size={16} aria-hidden="true" /> All locations
      </a>
      <section aria-labelledby="location-title" className="pane p-4 animate-land sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="location-title" className="flex items-center gap-2 text-lg font-semibold">
              <MapPin size={18} aria-hidden="true" className="shrink-0 text-primary" /> <span className="wrap-anywhere">{node.path}</span>
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{count} {count === 1 ? 'spool' : 'spools'}{node.children.length ? ', including sublocations' : ''}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setShowQr(true)} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line px-3 text-sm font-semibold hover:bg-zinc-50">
              <QrCode size={16} aria-hidden="true" /> Label
            </button>
            <button type="button" onClick={() => onAddHere(node.id)} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover">
              <Plus size={16} aria-hidden="true" /> Add spool here
            </button>
          </div>
        </div>
        {here.length === 0 ? (
          <p className="mt-4 border-t border-zinc-100 pt-4 text-sm text-muted-foreground">Nothing is stored here yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-zinc-100 border-t border-zinc-100">
            {here.map((spool) => (
              <li key={spool.id}>
                <a href={routeHref('filaments', spool.id)} className="flex min-h-14 items-center gap-3 py-2 hover:bg-zinc-50">
                  <span className="size-8 shrink-0 rounded-full border border-black/15" style={{ backgroundColor: spool.colorHex }} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{spool.brand} {spool.colorName}</span>
                    <span className="block truncate text-xs text-muted-foreground">{spool.material}{spool.locationId !== node.id ? ` · ${spool.location}` : ''}</span>
                  </span>
                  <span className={`text-sm tabular-nums ${isLowStock(spool) ? 'font-semibold text-amber-800' : 'text-zinc-700'}`}>
                    {formatWeight(spool.remainingWeightG)}{spool.quantity > 1 ? ` × ${spool.quantity}` : ''}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
      {showQr && <LocationQrModal node={node} onClose={() => setShowQr(false)} />}
    </div>
  );
}
