import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, MapPin, Plus, QrCode, Trash2, X } from 'lucide-react';
import {
  buildLocationTree,
  flattenLocationTree,
  MIN_LOCATION_LEVELS,
  type LocationNode,
  type StorageLocation,
} from '../../shared/locations';
import { api } from '../lib/api';
import { LocationQrModal } from './LocationQrModal';

interface LocationManagerProps {
  locations: StorageLocation[];
  onChanged: () => void;
  onToast: (message: string) => void;
}

export function LocationManager({ locations, onChanged, onToast }: LocationManagerProps) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [draftName, setDraftName] = useState('');
  const [parentId, setParentId] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [qrNode, setQrNode] = useState<LocationNode | null>(null);

  const tree = useMemo(() => buildLocationTree(locations), [locations]);
  const flat = useMemo(() => flattenLocationTree(tree), [tree]);
  const parents = flat.filter((node) => node.depth < 6);

  const addLocation = async () => {
    const name = draftName.trim();
    if (!name) return;
    setSaving(true);
    try {
      await api.createLocation({ name, parentId: parentId || null });
      setDraftName('');
      onChanged();
      onToast(`Added ${name}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not add that location');
    } finally {
      setSaving(false);
    }
  };

  const removeLocation = async (node: LocationNode) => {
    if (!window.confirm(`Delete ${node.path} and everything inside it?`)) return;
    try {
      await api.deleteLocation(node.id);
      onChanged();
      onToast(`Deleted ${node.name}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not delete that location');
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
      >
        <MapPin className="h-4 w-4" />
        Locations
      </button>
      {open && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-zinc-950/40 p-0 sm:items-center sm:p-6">
          <div className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-xl sm:rounded-3xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-zinc-900">Storage locations</h2>
                <p className="text-xs text-zinc-500">Two to six levels. A spool lives at level two or deeper.</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {tree.length === 0 ? (
                <p className="rounded-xl bg-zinc-50 px-3 py-4 text-sm text-zinc-500">
                  No locations yet. Add a room, then a shelf inside it.
                </p>
              ) : (
                <ul className="space-y-1">
                  {tree.map((node) => (
                    <LocationBranch
                      key={node.id}
                      node={node}
                      expanded={expanded}
                      onToggle={(id) => setExpanded((prev) => ({ ...prev, [id]: !prev[id] }))}
                      onDelete={(target) => void removeLocation(target)}
                      onQr={setQrNode}
                    />
                  ))}
                </ul>
              )}
            </div>
            <div className="space-y-2 border-t border-zinc-200 px-5 py-4">
              <div className="flex gap-2">
                <select
                  value={parentId}
                  onChange={(e) => setParentId(e.target.value)}
                  className="w-1/2 rounded-xl border border-zinc-300 px-3 py-2.5 text-sm"
                  aria-label="Inside"
                >
                  <option value="">Top level</option>
                  {parents.map((node) => (
                    <option key={node.id} value={node.id}>
                      {'· '.repeat(node.depth - 1)}{node.name}
                    </option>
                  ))}
                </select>
                <input
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder="Name, e.g. Shelf 1"
                  className="w-1/2 rounded-xl border border-zinc-300 px-3 py-2.5 text-sm"
                />
              </div>
              <button
                type="button"
                onClick={() => void addLocation()}
                disabled={saving || !draftName.trim()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                Add location
              </button>
            </div>
          </div>
        </div>
      )}
      <LocationQrModal node={qrNode} onClose={() => setQrNode(null)} />
    </>
  );
}

function LocationBranch({
  node,
  expanded,
  onToggle,
  onDelete,
  onQr,
}: {
  node: LocationNode;
  expanded: Record<string, boolean>;
  onToggle: (id: string) => void;
  onDelete: (node: LocationNode) => void;
  onQr: (node: LocationNode) => void;
}) {
  const isOpen = expanded[node.id] ?? true;
  const canHoldSpool = node.depth >= MIN_LOCATION_LEVELS;
  return (
    <li>
      <div className="flex items-center gap-1 rounded-lg py-1 pr-1" style={{ paddingLeft: (node.depth - 1) * 16 }}>
        {node.children.length > 0 ? (
          <button type="button" onClick={() => onToggle(node.id)} aria-label={isOpen ? 'Collapse' : 'Expand'} className="rounded p-1 text-zinc-400 hover:bg-zinc-100">
            {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
        ) : (
          <span className="w-6" />
        )}
        <span className="flex-1 truncate text-sm text-zinc-800">{node.name}</span>
        {canHoldSpool && (
          <button type="button" onClick={() => onQr(node)} aria-label={`QR for ${node.path}`} className="rounded p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700">
            <QrCode className="h-4 w-4" />
          </button>
        )}
        <button type="button" onClick={() => onDelete(node)} aria-label={`Delete ${node.name}`} className="rounded p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600">
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      {isOpen && node.children.length > 0 && (
        <ul>
          {node.children.map((child) => (
            <LocationBranch key={child.id} node={child} expanded={expanded} onToggle={onToggle} onDelete={onDelete} onQr={onQr} />
          ))}
        </ul>
      )}
    </li>
  );
}
