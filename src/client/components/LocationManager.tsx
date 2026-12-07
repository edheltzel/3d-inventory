import { useMemo, useState } from 'react';
import { ChevronRight, MapPin, Pencil, Plus, QrCode, Trash2 } from 'lucide-react';
import { buildLocationTree, flattenLocationTree, MAX_LOCATION_LEVELS, type LocationNode, type StorageLocation } from '../../shared/locations';
import type { Filament } from '../../shared/types';
import { api } from '../lib/api';
import { routeHref } from '../lib/route';
import { LocationQrModal } from './LocationQrModal';
import { useConfirm } from './ui/useConfirm';

interface LocationManagerProps {
  locations: StorageLocation[];
  onChanged: () => void;
  onToast: (message: string) => void;
  onSelect?: (location: StorageLocation) => void;
  spools?: Filament[];
}

const control = 'min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm';
const iconAction = 'grid size-11 shrink-0 place-items-center rounded-lg text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950';
const treeBranch = 'relative pl-3 before:absolute before:left-0 before:top-0 before:h-full before:w-px before:bg-zinc-300 last:before:h-[26px] after:absolute after:left-0 after:top-[26px] after:h-px after:w-3 after:bg-zinc-300';

export function LocationManager({ locations, onChanged, onToast, onSelect, spools = [] }: LocationManagerProps) {
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState('');
  const [renaming, setRenaming] = useState<LocationNode | null>(null);
  const [qrNode, setQrNode] = useState<LocationNode | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const tree = useMemo(() => buildLocationTree(locations), [locations]);
  const spoolCounts = useMemo(() => {
    const direct = new Map<string, number>();
    for (const spool of spools) if (spool.locationId) direct.set(spool.locationId, (direct.get(spool.locationId) ?? 0) + spool.quantity);
    const totals = new Map<string, number>();
    const total = (node: LocationNode): number => {
      const sum = (direct.get(node.id) ?? 0) + node.children.reduce((acc, child) => acc + total(child), 0);
      totals.set(node.id, sum);
      return sum;
    };
    tree.forEach(total);
    return totals;
  }, [spools, tree]);
  const parents = flattenLocationTree(tree).filter((node) => node.depth < MAX_LOCATION_LEVELS);

  const save = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const saved = renaming ? await api.renameLocation(renaming.id, name.trim()) : await api.createLocation({ name: name.trim(), parentId: parentId || null });
      setName('');
      setRenaming(null);
      if (parentId) setCollapsed((current) => ({ ...current, [parentId]: false }));
      onChanged();
      if (!renaming) onSelect?.(saved);
      const message = renaming ? 'Location renamed.' : onSelect ? 'Location added and selected for this spool.' : 'Location added.';
      if (onSelect) setNotice(message);
      else onToast(message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the location. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (node: LocationNode) => {
    if (busy || !(await confirm(`Remove ${node.name}?`, `“${node.path}”${node.children.length ? ' and its sublocations' : ''} will be removed. No spools will be deleted.`, 'Remove'))) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api.deleteLocation(node.id);
      setParentId('');
      setRenaming(null);
      setName('');
      onChanged();
      if (onSelect) setNotice('Location removed.');
      else onToast('Location removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove the location. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const renderNode = (node: LocationNode) => (
    <li key={node.id} className={node.depth > 1 ? treeBranch : undefined}>
      <div className="flex min-w-0 flex-wrap items-center border-b border-zinc-100 py-1">
        {node.children.length ? <button type="button" aria-label={`${collapsed[node.id] ? 'Expand' : 'Collapse'} ${node.path}`} aria-expanded={!collapsed[node.id]} className={iconAction} onClick={() => setCollapsed((current) => ({ ...current, [node.id]: !current[node.id] }))}>
          <ChevronRight size={16} className={collapsed[node.id] ? '' : 'rotate-90'} />
        </button> : <span className="grid size-11 shrink-0 place-items-center text-zinc-400" aria-hidden="true"><MapPin size={16} /></span>}
        {onSelect ? <span className="min-w-16 flex-1 wrap-anywhere pr-2 text-sm font-medium" title={node.path}>{node.name}</span> : <a href={routeHref('locations', node.id)} className="min-w-16 flex-1 wrap-anywhere py-2 pr-2 text-sm font-medium hover:underline" title={node.path}>{node.name}</a>}
        {!onSelect && <span className="mr-1 rounded-full bg-zinc-100 px-2 py-0.5 text-xs tabular-nums text-zinc-700">{spoolCounts.get(node.id) ?? 0} {(spoolCounts.get(node.id) ?? 0) === 1 ? 'spool' : 'spools'}</span>}
        {!onSelect && <button type="button" className={iconAction} aria-label={`QR for ${node.path}`} onClick={() => setQrNode(node)}><QrCode size={17} /></button>}
        <button type="button" className={iconAction} disabled={busy} aria-label={`Rename ${node.path}`} onClick={() => { setError(''); setRenaming(node); setName(node.name); }}><Pencil size={16} /></button>
        <button type="button" className={iconAction} disabled={busy} aria-label={`Remove ${node.path}`} onClick={() => void remove(node)}><Trash2 size={16} /></button>
      </div>
      {!collapsed[node.id] && node.children.length > 0 && <ul className="ml-[21px]">{node.children.map(renderNode)}</ul>}
    </li>
  );

  return (
    <div className={`grid gap-5 ${onSelect ? '' : 'xl:grid-cols-[minmax(0,1fr)_minmax(16rem,21rem)]'}`}>
      <section className={onSelect ? "min-w-0" : "min-w-0 rounded-xl border border-zinc-200 bg-white p-4"} aria-label="Saved locations">
        <h2 className="mb-2 font-semibold">Saved locations <span className="ml-1 text-sm font-normal text-zinc-600">{locations.length}</span></h2>
        {tree.length ? <ul>{tree.map(renderNode)}</ul> : <p className="py-3 text-sm text-zinc-600">No locations yet. Start with a place like “Desk drawer.”</p>}
      </section>
      <section className={onSelect ? "min-w-0 border-t border-zinc-200 pt-4" : "min-w-0 self-start rounded-xl border border-zinc-200 bg-white p-4"} aria-label={renaming ? 'Rename location' : 'New location'}>
        <h2 className="font-semibold">{renaming ? 'Rename location' : 'New location'}</h2>
        <p className="mb-4 mt-1 text-sm text-zinc-600">{renaming ? renaming.path : 'Use a name you’ll recognize. Put it inside another location only if needed.'}</p>
        <div className="grid gap-3">
          <label className="grid gap-1.5 text-sm font-medium">Location name
            <input className={control} value={name} maxLength={60} placeholder="e.g. Desk drawer" onChange={(event) => setName(event.target.value)} onKeyDown={(event) => {
              if (event.key === 'Enter') { event.preventDefault(); void save(); }
            }} />
          </label>
          {!renaming && <label className="grid gap-1.5 text-sm font-medium">Inside (optional)
            <select className={control} value={parentId} onChange={(event) => setParentId(event.target.value)}>
              <option value="">No parent location</option>
              {parents.map((node) => <option key={node.id} value={node.id}>{node.path}</option>)}
            </select>
          </label>}
          {notice && <p role="status" className="text-sm text-zinc-700">{notice}</p>}
          {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy || !name.trim()} onClick={() => void save()} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-zinc-900 px-3 text-sm font-semibold text-white hover:bg-zinc-700 disabled:opacity-50">
              {renaming ? <Pencil size={16} /> : <Plus size={16} />}{renaming ? 'Save name' : onSelect ? 'Add and select' : 'Add location'}
            </button>
            {renaming && <button type="button" disabled={busy} className="min-h-11 px-2 text-sm font-medium" onClick={() => { setRenaming(null); setName(''); setError(''); }}>Cancel rename</button>}
          </div>
        </div>
      </section>
      <LocationQrModal node={qrNode} onClose={() => setQrNode(null)} />
      {confirmDialog}
    </div>
  );
}
