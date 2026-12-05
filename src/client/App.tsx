import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Barcode,
  Camera,
  CheckCircle2,
  Disc3,
  FileSpreadsheet,
  Plus,
  Printer,
  Sparkles,
} from 'lucide-react';
import type { BarcodeMatch } from '../shared/barcode';
import { locationNeedsConfirm, type StorageLocation } from '../shared/locations';
import type { ConfigStatus, Filament, PrinterWithDetails } from '../shared/types';
import { api } from './lib/api';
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
import { LocationManager } from './components/LocationManager';
import { PrinterFormModal } from './components/PrinterFormModal';
import { PrinterList } from './components/PrinterList';
import { SpoolQrModal } from './components/SpoolQrModal';

type ActiveTab = 'filaments' | 'printers';

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('filaments');
  const [filaments, setFilaments] = useState<Filament[]>([]);
  const [printers, setPrinters] = useState<PrinterWithDetails[]>([]);
  const [locations, setLocations] = useState<StorageLocation[]>([]);
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const [barcodeMatch, setBarcodeMatch] = useState<BarcodeMatch | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [configStatus, setConfigStatus] = useState<ConfigStatus>({
    visionConfigured: false,
    visionProvider: 'fallback',
  });
  const [loading, setLoading] = useState(true);
  const [seedingSample, setSeedingSample] = useState(false);

  // Camera modal state
  const [cameraMode, setCameraMode] = useState<'filament' | 'printer' | null>(null);

  // Filament form state
  const [filamentFormOpen, setFilamentFormOpen] = useState(false);
  const [editingFilament, setEditingFilament] = useState<Filament | null>(null);
  const [captureDraft, setCaptureDraft] = useState<FilamentDraftFromCapture | null>(null);

  // QR modal state
  const [qrFilament, setQrFilament] = useState<Filament | null>(null);

  // Printer form state
  const [printerFormOpen, setPrinterFormOpen] = useState(false);
  const [editingPrinter, setEditingPrinter] = useState<PrinterWithDetails | null>(null);
  const [pendingPrinterPhoto, setPendingPrinterPhoto] = useState<string | null>(null);

  // Toast feedback
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(timer);
  }, [toast]);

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
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load inventory');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadAllData();
  }, [loadAllData]);

  const totalOverdue = useMemo(
    () => printers.reduce((sum, p) => sum + p.overdueCount, 0),
    [printers]
  );

  const handleSeedSample = async () => {
    setSeedingSample(true);
    try {
      await api.seedSampleWorkshop();
      await loadAllData();
      showToast('Loaded sample spools, printers, and maintenance schedules');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load sample data');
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

  const handleQuickAdjustWeight = async (filament: Filament, deltaG: number) => {
    const nextWeight = Math.max(0, filament.remainingWeightG + deltaG);
    try {
      await api.updateFilament(filament.id, { remainingWeightG: nextWeight });
      await loadAllData();
      showToast(`${filament.brand} ${filament.colorName} updated to ${nextWeight}g remaining`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to adjust weight');
    }
  };

  const handleConfirmLocation = async (filament: Filament) => {
    try {
      const confirmed = await api.confirmFilamentLocation(filament.id);
      setFilaments((current) => current.map((item) => item.id === confirmed.id ? confirmed : item));
      showToast(`${confirmed.brand} ${confirmed.colorName} is still at ${confirmed.location}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not confirm that location');
    }
  };

    const handleDeleteFilament = async (filament: Filament) => {
    if (!window.confirm(`Delete ${filament.brand} ${filament.colorName} (${filament.material})?`)) {
      return;
    }
    try {
      await api.deleteFilament(filament.id);
      await loadAllData();
      showToast(`Deleted ${filament.brand} ${filament.colorName}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete filament');
    }
  };

  const handleDeletePrinter = async (printer: PrinterWithDetails) => {
    if (
      !window.confirm(
        `Delete printer "${printer.name}" and its maintenance schedule? Any loaded spools will remain in filament inventory.`
      )
    ) {
      return;
    }
    try {
      await api.deletePrinter(printer.id);
      await loadAllData();
      showToast(`Deleted ${printer.name}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete printer');
    }
  };

  return (
    <div className="min-h-dvh bg-[#F6F6F4] pb-24 text-[#14161A] md:pb-10">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-900 text-orange-500 shadow-xs">
              <Disc3 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-zinc-900 sm:text-base">
                3D Inventory
              </h1>
              <p className="text-[11px] text-zinc-500">Filaments &amp; Printer Maintenance</p>
            </div>
          </div>

          {/* Desktop Navigation Tabs */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1 rounded-xl bg-zinc-100 p-1 md:flex"
          >
            <button
              type="button"
              onClick={() => setActiveTab('filaments')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
                activeTab === 'filaments'
                  ? 'bg-white text-zinc-900 shadow-2xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Disc3 className="h-4 w-4" />
              Filaments
              <span className="rounded-full bg-zinc-200/80 px-1.5 py-0.5 text-[11px] text-zinc-700">
                {filaments.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('printers')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
                activeTab === 'printers'
                  ? 'bg-white text-zinc-900 shadow-2xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Printer className="h-4 w-4" />
              Printers &amp; Maintenance
              {totalOverdue > 0 && (
                <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[11px] font-bold text-white">
                  {totalOverdue}
                </span>
              )}
            </button>
          </nav>

          {/* Header Actions */}
          <div className="flex items-center gap-2">
            <span
              title={
                configStatus.visionConfigured
                  ? `Server AI vision enabled (${configStatus.visionProvider})`
                  : 'Using local color extraction fallback (no AI vision API key configured)'
              }
              className={`hidden items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold lg:inline-flex ${
                configStatus.visionConfigured
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                  : 'bg-zinc-100 text-zinc-600 ring-1 ring-zinc-200'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              {configStatus.visionConfigured
                ? `Vision: ${configStatus.visionProvider}`
                : 'Local Color Fallback'}
            </span>

            {activeTab === 'filaments' ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEditingFilament(null);
                    setCaptureDraft(null);
                    setFilamentFormOpen(true);
                  }}
                  className="hidden items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 sm:inline-flex"
                >
                  <Plus className="h-4 w-4" />
                  Manual
                </button>
                <button
                  type="button"
                  onClick={() => setBarcodeOpen(true)}
                  className="hidden items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 sm:inline-flex"
                >
                  <Barcode className="h-4 w-4" />
                  Barcode
                </button>
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="hidden items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 sm:inline-flex"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  Import
                </button>
                <button
                  type="button"
                  onClick={() => setCameraMode('filament')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-orange-700 sm:text-sm"
                >
                  <Camera className="h-4 w-4" />
                  <span>Scan Spool</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEditingPrinter(null);
                  setPendingPrinterPhoto(null);
                  setPrinterFormOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-orange-700 sm:text-sm"
              >
                <Plus className="h-4 w-4" />
                <span>Add Printer</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 pt-5 sm:px-6">
        {activeTab === 'filaments' ? (
          <FilamentList
            filaments={filaments}
            printers={printers}
            loading={loading}
            locationManager={
              <LocationManager locations={locations} onChanged={() => void loadAllData()} onToast={showToast} />
            }
            staleLocationIds={
              new Set(filaments.filter((f) => locationNeedsConfirm(f.locationConfirmedAt)).map((f) => f.id))
            }
            onConfirmLocation={(filament) => void handleConfirmLocation(filament)}
            onScanNew={() => setCameraMode('filament')}
            onAddManual={() => {
              setEditingFilament(null);
              setCaptureDraft(null);
              setFilamentFormOpen(true);
            }}
            onEdit={(filament) => {
              setEditingFilament(filament);
              setCaptureDraft(null);
              setFilamentFormOpen(true);
            }}
            onDelete={(filament) => void handleDeleteFilament(filament)}
            onQuickAdjustWeight={(filament, delta) => void handleQuickAdjustWeight(filament, delta)}
            onShowQr={(filament) => setQrFilament(filament)}
            onSeedSample={filaments.length === 0 && printers.length === 0 ? handleSeedSample : undefined}
            seedingSample={seedingSample}
          />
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

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 backdrop-blur-md md:hidden"
      >
        <div className="mx-auto flex max-w-md items-center justify-center gap-2 px-3 pt-2">
          <button
            type="button"
            onClick={() => setBarcodeOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-zinc-700"
          >
            <Barcode className="h-3.5 w-3.5" />
            Barcode
          </button>
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-zinc-700"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Import a list
          </button>
        </div>
        <div className="mx-auto grid max-w-md grid-cols-3 items-center px-3 pt-1">
          <button
            type="button"
            onClick={() => setActiveTab('filaments')}
            className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold ${
              activeTab === 'filaments' ? 'text-orange-600' : 'text-zinc-500'
            }`}
          >
            <Disc3 className="h-5 w-5" />
            Filaments
          </button>

          <button
            type="button"
            onClick={() => setCameraMode('filament')}
            className="mx-auto -mt-5 flex h-14 w-14 flex-col items-center justify-center rounded-2xl bg-orange-600 text-white shadow-lg shadow-orange-600/30 active:scale-95"
            aria-label="Scan filament spool"
          >
            <Camera className="h-6 w-6" />
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('printers')}
            className={`relative flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold ${
              activeTab === 'printers' ? 'text-orange-600' : 'text-zinc-500'
            }`}
          >
            <div className="relative">
              <Printer className="h-5 w-5" />
              {totalOverdue > 0 && (
                <span className="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                  {totalOverdue}
                </span>
              )}
            </div>
            Printers
          </button>
        </div>
      </nav>

      {/* Modals */}
      <FilamentFormModal
        open={filamentFormOpen}
        editingFilament={editingFilament}
        captureDraft={captureDraft}
        barcodeMatch={barcodeMatch}
        printers={printers}
          locations={locations}
          onClose={() => {
          setFilamentFormOpen(false);
            setEditingFilament(null);
          setCaptureDraft(null);
          setBarcodeMatch(null);
        }}
        onRetakePhoto={() => {
          setFilamentFormOpen(false);
          setCameraMode('filament');
        }}
        onSaved={(saved, isEdit) => {
          setFilamentFormOpen(false);
          setEditingFilament(null);
          setCaptureDraft(null);
          setBarcodeMatch(null);
          void loadAllData();
          showToast(
            isEdit
              ? `Updated ${saved.brand} ${saved.colorName}`
              : `Added ${saved.brand} ${saved.colorName} (${saved.material})`
          );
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

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed right-4 bottom-24 z-50 flex items-center gap-2 rounded-xl bg-zinc-900 px-4 py-2.5 text-xs font-semibold text-white shadow-xl md:bottom-6"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
