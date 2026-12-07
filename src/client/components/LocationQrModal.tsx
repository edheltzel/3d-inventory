import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import QRCode from 'qrcode';
import type { LocationNode } from '../../shared/locations';
import { Sheet } from './ui/sheet';
import { Button } from './ui/button';

interface LocationQrModalProps {
  node: LocationNode | null;
  onClose: () => void;
}

function buildLocationQrPayload(node: LocationNode): string {
  const url = new URL(window.location.pathname, window.location.origin);
  url.searchParams.set('storage', node.id);
  return url.href;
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
    <Sheet label={`QR label for ${node.path}`} className="max-w-sm rounded-t-2xl p-5 sm:rounded-2xl" onClose={onClose}>
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">Location QR</h2>
            <p className="text-xs text-zinc-500">{node.path}</p>
          </div>
          <Button onPress={onClose} aria-label="Close" variant="ghost" size="icon-sm">
            <X className="h-4 w-4" />
          </Button>
        </div>
        {dataUrl ? (
          <a href={buildLocationQrPayload(node)} aria-label={`Add a spool at ${node.path}`} className="mx-auto block w-full max-w-64">
            <img src={dataUrl} alt={`QR code for ${node.path}`} className="w-full rounded-xl" />
          </a>
        ) : (
          <div className="h-64 animate-pulse rounded-xl bg-zinc-100" />
        )}
        <p className="mt-3 text-center text-xs text-zinc-500">
          Scan with your phone camera to open a new spool form with this location selected.
        </p>
    </Sheet>
  );
}
