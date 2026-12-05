import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import QRCode from 'qrcode';
import type { LocationNode } from '../../shared/locations';

interface LocationQrModalProps {
  node: LocationNode | null;
  onClose: () => void;
}

export function buildLocationQrPayload(node: LocationNode): string {
  return JSON.stringify({ v: 1, kind: 'location', id: node.id, path: node.path });
}

export function LocationQrModal({ node, onClose }: LocationQrModalProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!node) return;
    let cancelled = false;
    void QRCode.toDataURL(buildLocationQrPayload(node), { margin: 1, width: 320 }).then((url) => {
      if (!cancelled) setDataUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [node]);

  if (!node) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/50 p-0 sm:items-center sm:p-6">
      <div className="w-full max-w-sm rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">Location QR</h2>
            <p className="text-xs text-zinc-500">{node.path}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100">
            <X className="h-4 w-4" />
          </button>
        </div>
        {dataUrl ? (
          <img src={dataUrl} alt={`QR code for ${node.path}`} className="mx-auto w-full max-w-64 rounded-xl" />
        ) : (
          <div className="h-64 animate-pulse rounded-xl bg-zinc-100" />
        )}
        <p className="mt-3 text-center text-xs text-zinc-500">
          Stick this on the bin. Scanning it is not wired up yet; it carries the location id and path.
        </p>
      </div>
    </div>
  );
}
