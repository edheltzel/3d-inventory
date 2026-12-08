import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, X } from 'lucide-react';
import type { BarcodeMatch } from '../shared/barcode';
import { locationNeedsConfirm, locationPathFor, PUT_AWAY_LOCATION_ID, PUT_AWAY_LOCATION_NAME, type StorageLocation } from '../shared/locations';
import type { AccountStatus, ConfigStatus, Filament, PrinterWithDetails } from '../shared/types';
import { api } from './lib/api';
import { navigate, parseRoute, routeHref, useRouteHash } from './lib/route';
import {
  CameraCaptureModal,
  type CapturedFilamentPayload,
} from './components/CameraCaptureModal';
import {
  FilamentFormModal,
  type FilamentDraftFromCapture,
} from './components/FilamentFormModal';
import { FilamentList } from './components/FilamentList';
import { BarcodeScanModal } from './components/BarcodeScanModal';
import { ImportListModal } from './components/ImportListModal';
import { LocationDetail } from './components/LocationDetail';
import { LocationManager } from './components/LocationManager';
import { PrinterFormModal } from './components/PrinterFormModal';
import { PrinterList } from './components/PrinterList';
import { SpoolQrModal } from './components/SpoolQrModal';

import { WorkshopNavigation } from './components/WorkshopNavigation';
import { toast } from 'sonner';
import { Toaster } from './components/ui/sonner';
import { useConfirm } from './components/ui/useConfirm';
import { VisionSettingsSheet, visionSettingsEnabled } from "./components/VisionSettingsSheet";
import { AccountSheet, accountInitial } from './components/AccountSheet';
import { consumeVisionRedirectOutcome, getVisionSettingsCallback } from "./lib/vision-redirect";

export function App() {
  const { confirm, dialog: confirmDialog } = useConfirm();
  const route = parseRoute(useRouteHash());
  const activeTab = route.section;
  const [filaments, setFilaments] = useState<Filament[]>([]);
  const [printers, setPrinters] = useState<PrinterWithDetails[]>([]);
  const [locations, setLocations] = useState<StorageLocation[]>([]);
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const [barcodeMatch, setBarcodeMatch] = useState<BarcodeMatch | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [configStatus, setConfigStatus] = useState<ConfigStatus>({
    visionConfigured: false,
    visionProvider: 'fallback',
    visionSource: 'fallback',
  });
  const [visionCallback, setVisionCallback] = useState(() => visionSettingsEnabled
    ? getVisionSettingsCallback(new URL(window.location.href))
    : { open: false, outcome: null });
  const visionOutcome = visionCallback.outcome;
  const [visionOpen, setVisionOpen] = useState(visionCallback.open);
  const [loading, setLoading] = useState(true);
  const [account, setAccount] = useState<AccountStatus | null>(null);
  const [accountError, setAccountError] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  useEffect(() => {
    if (!visionSettingsEnabled) return;
    let stale = false;
    setAccountError(false);
    api.getAccount().then((status) => {
      if (!stale) setAccount(status);
    }).catch(() => {
      if (stale) return;
      setAccount(null);
      setAccountError(true);
    });
    return () => { stale = true; };
  }, [accountOpen]);

  useEffect(() => {
    if (!visionSettingsEnabled) return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has('vision')) return;
    consumeVisionRedirectOutcome(url);
    window.history.replaceState(window.history.state, '', url);
  }, []);
  const [seedingSample, setSeedingSample] = useState(false);

  // Camera modal state
  const [cameraMode, setCameraMode] = useState<'filament' | 'printer' | null>(null);

  // Filament form state
  const [newSpoolOpen, setNewSpoolOpen] = useState(false);
  const [formLocationId, setFormLocationId] = useState('');
  const pendingLocation = useRef(new URLSearchParams(window.location.search).get('storage'));
  const editingFilament = route.spoolId ? filaments.find((filament) => filament.id === route.spoolId) ?? null : null;
  const missingSpool = Boolean(route.spoolId) && !loading && !editingFilament;
  const filamentFormOpen = newSpoolOpen || Boolean(editingFilament);
  const setFilamentFormOpen = (open: boolean) => {
    setNewSpoolOpen(open);
    if (!open && route.spoolId) navigate(routeHref('filaments'), { replace: true });
  };
  const setEditingFilament = (filament: Filament | null) => {
    if (filament) navigate(routeHref('filaments', filament.id));
    else if (route.spoolId) navigate(routeHref('filaments'), { replace: true });
  };
  const [captureDraft, setCaptureDraft] = useState<FilamentDraftFromCapture | null>(null);

  // QR modal state
  const [qrFilament, setQrFilament] = useState<Filament | null>(null);

  // Printer form state
  const [printerFormOpen, setPrinterFormOpen] = useState(false);
  const [editingPrinter, setEditingPrinter] = useState<PrinterWithDetails | null>(null);
  const [pendingPrinterPhoto, setPendingPrinterPhoto] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    toast.success(message);
  }, []);
  const showError = useCallback((message: string) => {
    toast.error(message, { duration: Infinity, closeButton: true });
  }, []);

  const loadAllData = useCallback(async () => {
    try {
      const lList = await api.listLocations();
      const [fList, pList, status] = await Promise.all([
        api.listFilaments(),
        api.listPrinters(),
        api.getConfigStatus(),
      ]);
      setFilaments(fList);
      setPrinters(pList);
      setLocations(lList);
      setConfigStatus(status);
      const requested = pendingLocation.current;
      if (requested !== null) {
        pendingLocation.current = null;
        const url = new URL(window.location.href);
        url.searchParams.delete('storage');
        window.history.replaceState(window.history.state, '', url);
        if (lList.some((location) => location.id === requested)) {
          setFormLocationId(requested);
          setFilamentFormOpen(true);
        } else {
          showError('This storage location is no longer available.');
        }
      }
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to load inventory');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadAllData();
  }, [loadAllData]);


  const handleSeedSample = async () => {
    setSeedingSample(true);
    try {
      await api.seedSampleWorkshop();
      await loadAllData();
      showToast('Loaded sample spools, printers, and maintenance schedules');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Could not load sample data');
    } finally {
      setSeedingSample(false);
    }
  };

  const handleFilamentCaptured = (payload: CapturedFilamentPayload) => {
    setCameraMode(null);
    setEditingFilament(null);
    setCaptureDraft({
      photoDataUrl: payload.photo.dataUrl,
      analysis: payload.analysis,
    });
    setFilamentFormOpen(true);
  };

  const weightQueue = useRef(new Map<string, { latest: number; settled: number; weight: number; chain: Promise<unknown>; undoTo: number | null; burst: number; toastKey: number; toastOpen: boolean }>());
  const filamentsRef = useRef(filaments);
  useEffect(() => {
    filamentsRef.current = filaments;
  }, [filaments]);

  const weightToastId = (filamentId: string, toastKey: number) => `weight-${filamentId}-${toastKey}`;

  const endWeightUndo = (filamentId: string) => {
    const entry = weightQueue.current.get(filamentId);
    if (!entry) return;
    entry.undoTo = null;
    entry.toastOpen = false;
    toast.dismiss(weightToastId(filamentId, entry.toastKey));
  };

  const queueWeight = (filamentId: string, nextFor: (previous: number) => number, onSaved: (saved: Filament) => void) => {
    const known = filamentsRef.current.find((item) => item.id === filamentId)?.remainingWeightG ?? 0;
    const entry = weightQueue.current.get(filamentId) ?? { latest: 0, settled: 0, weight: known, chain: Promise.resolve(), undoTo: null, burst: 0, toastKey: 0, toastOpen: false };
    const previous = entry.settled === entry.latest ? known : entry.weight;
    const nextWeight = nextFor(previous);
    const ticket = entry.latest + 1;
    const apply = (remainingWeightG: number) =>
      setFilaments((current) => current.map((item) => item.id === filamentId ? { ...item, remainingWeightG } : item));
    apply(nextWeight);
    const chain = entry.chain.then(async () => {
      try {
        const saved = await api.updateFilament(filamentId, { remainingWeightG: nextWeight });
        if (weightQueue.current.get(filamentId)?.latest === ticket) {
          setFilaments((current) => current.map((item) => item.id === saved.id ? saved : item));
          onSaved(saved);
        }
      } catch (err) {
        const current = weightQueue.current.get(filamentId);
        if (current?.latest === ticket) {
          weightQueue.current.set(filamentId, { ...current, weight: previous });
          apply(previous);
          endWeightUndo(filamentId);
        }
        showError(err instanceof Error ? `Weight not saved: ${err.message}` : 'Weight not saved. Try again.');
      } finally {
        const current = weightQueue.current.get(filamentId);
        if (current) current.settled = Math.max(current.settled, ticket);
      }
    });
    weightQueue.current.set(filamentId, { ...entry, latest: ticket, weight: nextWeight, chain });
    return previous;
  };

  const undoWeight = (filamentId: string, burst: number) => {
    const entry = weightQueue.current.get(filamentId);
    if (!entry || entry.burst !== burst || entry.undoTo === null) return;
    if (!filamentsRef.current.some((item) => item.id === filamentId)) return;
    const target = entry.undoTo;
    entry.undoTo = null;
    entry.toastOpen = false;
    queueWeight(filamentId, () => target, (saved) =>
      showToast(`${saved.brand} ${saved.colorName}: back to ${saved.remainingWeightG} g`));
  };

  const showWeightToast = (saved: Filament) => {
    const entry = weightQueue.current.get(saved.id);
    if (!entry) return;
    if (!entry.toastOpen) entry.toastKey += 1;
    entry.toastOpen = true;
    const { burst, toastKey } = entry;
    const endBurst = () => {
      const current = weightQueue.current.get(saved.id);
      if (current?.toastKey !== toastKey) return;
      current.toastOpen = false;
      if (current.burst === burst && current.settled === current.latest) current.undoTo = null;
    };
    toast.success(`${saved.brand} ${saved.colorName}: ${saved.remainingWeightG} g left`, {
      id: weightToastId(saved.id, toastKey),
      action: { label: 'Undo', onClick: () => undoWeight(saved.id, burst) },
      onDismiss: endBurst,
      onAutoClose: endBurst,
    });
  };

  const handleQuickAdjustWeight = (filament: Filament, deltaG: number) => {
    const previous = queueWeight(filament.id, (weight) => Math.max(0, weight + deltaG), showWeightToast);
    const entry = weightQueue.current.get(filament.id);
    if (entry && entry.undoTo === null) {
      entry.undoTo = previous;
      entry.burst += 1;
    }
  };

  const handleConfirmLocation = async (filament: Filament) => {
    try {
      const confirmed = await api.confirmFilamentLocation(filament.id);
      setFilaments((current) => current.map((item) => item.id === confirmed.id ? confirmed : item));
      showToast(`${confirmed.brand} ${confirmed.colorName} is still at ${confirmed.location}`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Could not confirm that location');
    }
  };

  const handlePutAway = async (filament: Filament) => {
    if (!locationPathFor(locations, filament.lastLocationId)) {
      setCaptureDraft(null);
      setEditingFilament(filament);
      return;
    }
    try {
      const saved = await api.updateFilament(filament.id, {
        locationId: filament.lastLocationId,
        expectedLocationId: PUT_AWAY_LOCATION_ID,
      });
      setFilaments((current) => current.map((item) => item.id === saved.id ? saved : item));
      showToast(`Put ${saved.brand} ${saved.colorName} away in ${saved.location}`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Could not put that spool away');
      void loadAllData();
    }
  };

    const handleDeleteFilament = async (filament: Filament) => {
    if (!(await confirm('Delete this spool?', `${filament.brand} ${filament.colorName} (${filament.material}) and its photo will be removed.`))) {
      return;
    }
    try {
      await api.deleteFilament(filament.id);
      endWeightUndo(filament.id);
      await loadAllData();
      showToast(`Deleted ${filament.brand} ${filament.colorName}`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to delete filament');
    }
  };

  const handleDeletePrinter = async (printer: PrinterWithDetails) => {
    if (!(await confirm(`Delete ${printer.name}?`, 'Its maintenance schedule will be removed. Loaded spools stay in your inventory.'))) {
      return;
    }
    try {
      await api.deletePrinter(printer.id);
      await loadAllData();
      showToast(`Deleted ${printer.name}`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to delete printer');
    }
  };

  const openManualSpool = () => {
    setEditingFilament(null);
    setCaptureDraft(null);
    setBarcodeMatch(null);
    setFormLocationId('');
    setFilamentFormOpen(true);
  };

  return (
    <div className="min-h-dvh text-ink">
      <WorkshopNavigation section={activeTab} spoolCount={filaments.reduce((sum, spool) => sum + spool.quantity, 0)} overdueCount={printers.reduce((sum, printer) => sum + printer.overdueCount, 0)} onNavigate={() => {
        window.scrollTo(0, 0);
      }} onManual={openManualSpool} onPhoto={() => setCameraMode('filament')}
        onBarcode={() => setBarcodeOpen(true)} onImport={() => setImportOpen(true)}
        onVisionSettings={visionSettingsEnabled ? () => setVisionOpen(true) : undefined}
        accountInitial={accountInitial(account)}
        accountLabel={!account ? 'Account' : account.signedIn && account.email ? `Account, signed in as ${account.email}` : 'Account, not signed in'}
        onAccount={visionSettingsEnabled ? () => setAccountOpen(true) : undefined} />
      <div>
        <main className="mx-auto max-w-[1320px] px-4 pt-5 pb-[120px] sm:px-6 lg:pt-8 lg:pr-8 lg:pb-16 lg:pl-28">
          <div className="mb-6 space-y-1.5 animate-land lg:mb-8">
            <h1 className="text-[28px] leading-[1.1] font-semibold tracking-[-0.025em] sm:text-[38px]">{activeTab === 'filaments' ? 'Filament inventory' : activeTab === 'locations' ? 'Storage locations' : 'Printers'}</h1>
            <p className="text-[15px] text-muted-foreground">{activeTab === 'filaments' ? 'See what you have, how much is left, and where it’s stored.' : activeTab === 'locations' ? 'Organize the places where you keep your spools.' : 'Manage your printers and see what maintenance is due.'}</p>
          </div>
          {missingSpool && (
            <p role="alert" className="mb-4 rounded-2xl bg-warn-soft px-4 py-3 text-sm text-warn">
              That spool isn’t in your inventory anymore. <a className="font-semibold underline" href={routeHref('filaments')}>Show all spools</a>
            </p>
          )}
          {activeTab === 'filaments' ? (
            <FilamentList
              filaments={filaments}
              printers={printers}
              loading={loading}
              locations={locations}
              staleLocationIds={
                new Set(filaments.filter((f) => locationNeedsConfirm(f.locationConfirmedAt)).map((f) => f.id))
              }
              onConfirmLocation={(filament) => void handleConfirmLocation(filament)}
              onPutAway={(filament) => void handlePutAway(filament)}
              onScanNew={() => setCameraMode('filament')}
              onAddManual={openManualSpool}
              onEdit={(filament) => {
                setCaptureDraft(null);
                setEditingFilament(filament);
              }}
              onDelete={(filament) => void handleDeleteFilament(filament)}
              onQuickAdjustWeight={handleQuickAdjustWeight}
              onShowQr={(filament) => setQrFilament(filament)}
              onSeedSample={filaments.length === 0 && printers.length === 0 ? handleSeedSample : undefined}
              seedingSample={seedingSample}
            />
          ) : activeTab === 'locations' ? (
            route.locationId ? (
              <LocationDetail locationId={route.locationId} locations={locations} spools={filaments} onAddHere={(locationId) => {
                openManualSpool();
                setFormLocationId(locationId);
              }} />
            ) : (
              <LocationManager locations={locations} spools={filaments} onChanged={() => void loadAllData()} onToast={showToast} />
            )
          ) : (
            <PrinterList
              printers={printers}
              loading={loading}
              onAddPrinter={() => {
                setEditingPrinter(null);
                setPendingPrinterPhoto(null);
                setPrinterFormOpen(true);
              }}
              onEditPrinter={(printer) => {
                setEditingPrinter(printer);
                setPendingPrinterPhoto(null);
                setPrinterFormOpen(true);
              }}
              onDeletePrinter={(printer) => void handleDeletePrinter(printer)}
              onRefresh={loadAllData}
              onToast={showToast}
            />
          )}
        </main>
      </div>

      <FilamentFormModal
        open={filamentFormOpen}
        editingFilament={editingFilament}
        captureDraft={captureDraft}
        barcodeMatch={barcodeMatch}
        printers={printers}
        locations={locations}
        onLocationsChanged={() => void loadAllData()}
        onLocationToast={showToast}
        initialLocationId={formLocationId}
        onClose={() => {
          setFormLocationId('');
          setFilamentFormOpen(false);
          setEditingFilament(null);
          setCaptureDraft(null);
          setBarcodeMatch(null);
        }}
        onRetakePhoto={() => {
          setFilamentFormOpen(false);
          setCameraMode('filament');
        }}
        onSaveFailed={() => void api.listPrinters().then(setPrinters, () => undefined)}
        onSaved={(saved, isEdit, putAway, deleted) => {
          setFormLocationId('');
          if (isEdit) endWeightUndo(saved.id);
          setFilamentFormOpen(false);
          setEditingFilament(null);
          setCaptureDraft(null);
          setBarcodeMatch(null);
          void loadAllData();
          const message = isEdit
            ? `Updated ${saved.brand} ${saved.colorName}`
            : `Added ${saved.brand} ${saved.colorName} (${saved.material})`;
          const moved = putAway.length ? ` Moved ${putAway.join(', ')} to ${locationPathFor(locations, PUT_AWAY_LOCATION_ID) ?? PUT_AWAY_LOCATION_NAME}.` : '';
          showToast(`${message}.${moved}${deleted ? ` Deleted ${deleted}.` : ''}`);
        }}
      />

      <SpoolQrModal filament={qrFilament} onClose={() => setQrFilament(null)} />

      <PrinterFormModal
        open={printerFormOpen}
        editingPrinter={editingPrinter}
        pendingPhotoDataUrl={pendingPrinterPhoto}
        onClose={() => {
          setPrinterFormOpen(false);
          setEditingPrinter(null);
          setPendingPrinterPhoto(null);
        }}
        onRequestPhotoCapture={() => setCameraMode('printer')}
        onClearPendingPhoto={() => setPendingPrinterPhoto(null)}
        onSaved={(saved, isEdit) => {
          setPrinterFormOpen(false);
          setEditingPrinter(null);
          setPendingPrinterPhoto(null);
          void loadAllData();
          showToast(isEdit ? `Updated ${saved.name}` : `Added ${saved.name}`);
        }}
      />

      <CameraCaptureModal
        open={cameraMode !== null}
        mode={cameraMode ?? 'filament'}
        configStatus={configStatus}
        onClose={() => setCameraMode(null)}
        onFilamentCaptured={handleFilamentCaptured}
        onPrinterPhotoCaptured={(photo) => {
          setCameraMode(null);
          setPendingPrinterPhoto(photo.dataUrl);
        }}
        onManualFallback={() => {
          setCameraMode(null);
          setEditingFilament(null);
          setCaptureDraft(null);
          setFilamentFormOpen(true);
        }}
      />

      <BarcodeScanModal
        open={barcodeOpen}
        onClose={() => setBarcodeOpen(false)}
        onLabel={(scan) => {
          setBarcodeOpen(false);
          navigate(routeHref(scan.kind === 'spool' ? 'filaments' : 'locations', scan.id));
        }}
        onManual={() => {
          setBarcodeOpen(false);
          setEditingFilament(null);
          setCaptureDraft(null);
          setBarcodeMatch(null);
          setFilamentFormOpen(true);
        }}
        onMatch={(match) => {
          setBarcodeOpen(false);
          setEditingFilament(null);
          setCaptureDraft(null);
          setBarcodeMatch(match);
          setFilamentFormOpen(true);
        }}
      />

      <ImportListModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={(count) => {
          setImportOpen(false);
          void loadAllData();
          showToast(`Imported ${count} ${count === 1 ? 'spool' : 'spools'}`);
        }}
      />

      {visionSettingsEnabled && visionOpen && <VisionSettingsSheet redirectOutcome={visionOutcome}
        onConfigChange={setConfigStatus} onClose={() => { setVisionOpen(false); setVisionCallback({ open: false, outcome: null }); }} />}
      {visionSettingsEnabled && accountOpen && <AccountSheet account={account} loadError={accountError} onClose={() => setAccountOpen(false)} />}
      <Toaster />
      {confirmDialog}
    </div>
  );
}
