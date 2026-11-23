import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, QrCode, X } from 'lucide-react';
import type { Filament, SpoolQrPayload } from '../../shared/types';
import { formatWeight } from '../lib/format';

interface SpoolQrModalProps {
  filament: Filament | null;
  onClose: () => void;
}

export function buildSpoolQrPayload(filament: Filament): SpoolQrPayload {
  // Per README product lock: manufacturer, filament type, color, weight (diameter excluded).
  return {
    v: 1,
    id: filament.id,
    manufacturer: filament.brand,
    filamentType: filament.material,
    color: filament.colorName,
    weight: filament.freshWeightG,
  };
}

export function SpoolQrModal({ filament, onClose }: SpoolQrModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    if (!filament) {
      setQrDataUrl('');
      return;
    }
    const payload = buildSpoolQrPayload(filament);
    QRCode.toDataURL(JSON.stringify(payload), {
      width: 280,
      margin: 2,
      color: { dark: '#14161A', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [filament]);

  if (!filament) return null;

  const payload = buildSpoolQrPayload(filament);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Spool QR bundle"
    >
      <div className="w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-orange-600" />
            <h2 className="text-sm font-semibold text-zinc-900">Spool QR Label</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100"
            aria-label="Close QR modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 text-center">
          <div className="mx-auto inline-flex flex-col items-center rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
            {qrDataUrl ? (
              <img src={qrDataUrl} alt="Spool QR Code" className="h-52 w-52" />
            ) : (
              <div className="h-52 w-52 animate-pulse rounded-xl bg-zinc-100" />
            )}
            <div className="mt-2 flex items-center gap-2">
              <span
                className="h-3.5 w-3.5 rounded-full border border-zinc-300"
                style={{ backgroundColor: filament.colorHex }}
              />
              <span className="text-xs font-semibold text-zinc-900">
                {payload.manufacturer} · {payload.filamentType}
              </span>
            </div>
            <p className="text-[11px] text-zinc-500">
              {payload.color} · {formatWeight(payload.weight)}
            </p>
          </div>

          <p className="mt-3 text-[11px] text-zinc-500">
            Encodes manufacturer, filament type, color, and weight (diameter excluded per spec).
          </p>

          <div className="mt-4 flex gap-2">
            {qrDataUrl && (
              <a
                href={qrDataUrl}
                download={`spool-qr-${filament.brand.toLowerCase().replace(/\s+/g, '-')}-${filament.material.toLowerCase()}.png`}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-zinc-800"
              >
                <Download className="h-3.5 w-3.5" />
                Download PNG
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-300 px-4 py-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
