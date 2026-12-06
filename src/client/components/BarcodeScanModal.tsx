import { useEffect, useRef, useState } from 'react';
import { Barcode, Loader2, X } from 'lucide-react';
import { OFD_REFRESH_INTERVALS, type BarcodeMatch, type OfdRefreshInterval } from '../../shared/barcode';
import { api } from '../lib/api';
import { parseScan, type ScanResult } from '../lib/scan';
import { Sheet } from './ui/Sheet';

const CADENCE_KEY = 'inventory:ofd-refresh-interval';

function readCadence(): OfdRefreshInterval {
  try {
    const saved = window.localStorage.getItem(CADENCE_KEY);
    return OFD_REFRESH_INTERVALS.find((interval) => interval === saved) ?? 'daily';
  } catch {
    return 'daily';
  }
}

interface BarcodeScanModalProps {
  open: boolean;
  onClose: () => void;
  onMatch: (match: BarcodeMatch) => void;
  onManual: () => void;
  onLabel: (scan: Exclude<ScanResult, { kind: 'barcode' }>) => void;
}

type BarcodeDetectorLike = {
  detect: (source: CanvasImageSource) => Promise<Array<{ rawValue?: string }>>;
};

export function BarcodeScanModal({ open, onClose, onMatch, onManual, onLabel }: BarcodeScanModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lookupRef = useRef<AbortController | null>(null);
  const [code, setCode] = useState('');
  const [cadence, setCadence] = useState(readCadence);
  const [looking, setLooking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [matches, setMatches] = useState<BarcodeMatch[] | null>(null);
  const [cameraOn, setCameraOn] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCode('');
    setError(null);
    setMatches(null);
    setLooking(false);
    setCameraOn(false);

    const Detector = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike }).BarcodeDetector;
    const video = videoRef.current;
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    const stopCamera = () => {
      stopped = true;
      window.clearTimeout(timer);
      if (video && video.srcObject === stream) video.srcObject = null;
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
    };

    if (Detector && video && navigator.mediaDevices?.getUserMedia) {
      void (async () => {
        try {
          const detector = new Detector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'qr_code'] });
          const acquired = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
          if (stopped) {
            acquired.getTracks().forEach((track) => track.stop());
            return;
          }
          stream = acquired;
          video.srcObject = stream;
          await video.play();
          if (stopped) return;
          setCameraOn(true);
          const tick = async () => {
            if (stopped) return;
            const found = await Promise.resolve().then(() => detector.detect(video)).catch(() => []);
            if (stopped) return;
            const raw = found.find((item) => item.rawValue)?.rawValue;
            if (raw) {
              stopCamera();
              setCameraOn(false);
              const scan = parseScan(raw);
              if (scan.kind === 'barcode') setCode(scan.code);
              else onLabel(scan);
            } else {
              timer = window.setTimeout(() => void tick(), 400);
            }
          };
          void tick();
        } catch {
          if (stopped) return;
          stopCamera();
          setCameraOn(false);
        }
      })();
    }

    return () => {
      stopCamera();
      lookupRef.current?.abort();
    };
  }, [open]);

  const lookup = async (raw: string) => {
    lookupRef.current?.abort();
    const request = new AbortController();
    lookupRef.current = request;
    setLooking(true);
    setError(null);
    setMatches(null);
    try {
      const result = await api.lookupBarcode(raw, cadence, request.signal);
      if (request.signal.aborted) return;
      if (result.matches.length === 0) setError('No match in the Open Filament Database.');
      setMatches(result.matches);
    } catch (err) {
      if (!request.signal.aborted) setError(err instanceof Error ? err.message : 'Lookup failed.');
    } finally {
      if (!request.signal.aborted) setLooking(false);
    }
  };

  if (!open) return null;

  return (
    <Sheet label="Scan a barcode or label" className="max-w-md rounded-t-2xl p-5 sm:rounded-2xl" onClose={onClose}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="inline-flex items-center gap-2 text-base font-semibold text-zinc-900">
            <Barcode className="h-4 w-4" /> Scan a barcode or label
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100">
            <X className="h-4 w-4" />
          </button>
        </div>
        <video ref={videoRef} muted playsInline className={`mb-3 aspect-video w-full rounded-xl bg-zinc-900 object-cover ${cameraOn ? '' : 'hidden'}`} />
        {!cameraOn && (
          <p className="mb-3 text-xs text-zinc-500">
            Scan a maker’s barcode, a spool label or a location label. You can also type or paste the code.
          </p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const scan = parseScan(code);
            if (scan.kind !== 'barcode') onLabel(scan);
            else if (scan.code) void lookup(scan.code);
          }}
          className="flex gap-2"
        >
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            aria-label="Barcode or label code"
            placeholder="UPC, EAN, or label link"
            className="flex-1 rounded-xl border border-zinc-300 px-3 py-2.5 text-sm"
          />
          <button type="submit" disabled={looking || !code.trim()} className="rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
            {looking ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Look up'}
          </button>
        </form>
        <label className="mt-2 flex flex-wrap items-center justify-between gap-x-3 text-xs text-zinc-600">
          Database refresh
          <select className="min-h-10 rounded-lg border border-zinc-300 bg-white px-2 capitalize" value={cadence}
            onChange={(event) => {
              const selected = OFD_REFRESH_INTERVALS.find((interval) => interval === event.target.value);
              if (!selected) return;
              setCadence(selected);
              try { window.localStorage.setItem(CADENCE_KEY, selected); } catch { return; }
            }}>
            {OFD_REFRESH_INTERVALS.map((interval) => <option key={interval} value={interval}>{interval}</option>)}
          </select>
        </label>
        {error && <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">{error}</p>}
        <button type="button" onClick={onManual} className="mt-2 min-h-10 text-sm font-semibold text-zinc-700 underline">
          Enter spool details manually
        </button>
        {matches && matches.length > 0 && (
          <ul className="mt-3 space-y-2">
            {matches.map((match, index) => (
              <li key={`${match.gtin}-${index}`}>
                <button
                  type="button"
                  onClick={() => onMatch(match)}
                  className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-left hover:border-accent/60"
                >
                  <span className="block text-sm font-semibold text-zinc-900">{match.brand}</span>
                  <span className="block text-xs text-zinc-500">
                    {[match.material, match.colorName, match.weightGrams ? `${match.weightGrams} g` : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
    </Sheet>
  );
}
