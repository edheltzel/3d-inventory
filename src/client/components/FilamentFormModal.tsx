import { useEffect, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  Camera,
  Check,
  Info,
  Layers,
  Loader2,
  Printer,
  Sparkles,
  X,
} from 'lucide-react';
import {
  FILAMENT_MATERIALS,
  type Filament,
  type FilamentInput,
  type FilamentMaterial,
  type FilamentSource,
  type FilamentSourcedData,
  type PrinterWithDetails,
  type VisionAnalysisResult,
} from '../../shared/types';
import { findNearestFilamentColor, normalizeHexColor } from '../../shared/colors';
import {
  buildLocationTree,
  flattenLocationTree,
  DEFAULT_FILAMENT_LOCATION,
  isAwaitingPutAway,
  locationPathFor,
  PUT_AWAY_LOCATION_ID,
  PUT_AWAY_LOCATION_NAME,
  spoolsToPutAway,
  type StorageLocation,
} from '../../shared/locations';
import type { BarcodeMatch } from '../../shared/barcode';
import { api } from '../lib/api';
import { placementFields } from '../lib/placement';
import { Checkbox } from './ui/checkbox';
import { useConfirm } from './ui/useConfirm';
import { Sheet } from './ui/sheet';
import { formatWeight, isLowStock, remainingFraction } from '../lib/format';
import { LocationManager } from './LocationManager';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';
import { NativeSelect, NativeSelectOption } from './ui/native-select';
import { Button } from './ui/button';
import { Toggle } from './ui/toggle';

const POPULAR_BRANDS = [
  'Bambu Lab',
  'Polymaker',
  'Prusament',
  'eSUN',
  'Overture',
  'Hatchbox',
  'Elegoo',
  'Sunlu',
];

const WEIGHT_PRESETS = [250, 500, 750, 1000, 2000];

export interface FilamentDraftFromCapture {
  photoDataUrl: string;
  analysis: VisionAnalysisResult;
}

interface FilamentFormModalProps {
  open: boolean;
  editingFilament: Filament | null;
  captureDraft: FilamentDraftFromCapture | null;
  barcodeMatch: BarcodeMatch | null;
  printers: PrinterWithDetails[];
  locations: StorageLocation[];
  initialLocationId: string;
  onLocationsChanged: () => void;
  onLocationToast: (message: string) => void;
  onClose: () => void;
  onRetakePhoto: () => void;
  onSaved: (filament: Filament, isEdit: boolean, putAway: string[], deleted: string | null) => void;
  onSaveFailed: () => void;
}

export function FilamentFormModal({
  open,
  editingFilament,
  captureDraft,
  barcodeMatch,
  printers,
  locations,
  initialLocationId,
  onLocationsChanged,
  onLocationToast,
  onClose,
  onRetakePhoto,
  onSaved,
  onSaveFailed,
}: FilamentFormModalProps) {
  const [brand, setBrand] = useState('');
  const [colorName, setColorName] = useState('');
  const [colorHex, setColorHex] = useState('#EA580C');
  const [material, setMaterial] = useState<FilamentMaterial>('PLA');
  const [freshWeightG, setFreshWeightG] = useState(1000);
  const [remainingWeightG, setRemainingWeightG] = useState(1000);
  const [quantity, setQuantity] = useState(1);
  const [diameterMm, setDiameterMm] = useState(1.75);
  const [locationMode, setLocationMode] = useState<'storage' | 'printer'>('storage');
  const [location, setLocation] = useState('');
  const [newLocation, setNewLocation] = useState<StorageLocation | null>(null);
  const [locationId, setLocationId] = useState<string>('');
  const [printerId, setPrinterId] = useState<string>('');
  const [loadAsAdditional, setLoadAsAdditional] = useState(false);
  const [retireId, setRetireId] = useState('');
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [notes, setNotes] = useState('');
  const [existingPhotoUrl, setExistingPhotoUrl] = useState<string | null>(null);
  const [pendingPhotoDataUrl, setPendingPhotoDataUrl] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [detectionBanner, setDetectionBanner] = useState<{
    kind: 'ai' | 'fallback';
    text: string;
  } | null>(null);
  const [source, setSource] = useState<FilamentSource>('manual');
  const [sourced, setSourced] = useState<FilamentSourcedData | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setNewLocation(null);
  }, [open]);

  useEffect(() => {
    if (newLocation && locations.some((entry) => entry.id === newLocation.id)) setNewLocation(null);
  }, [locations, newLocation]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setLoadAsAdditional(false);
    setRetireId('');

    if (editingFilament) {
      const putAwayTarget =
        isAwaitingPutAway(editingFilament) && locations.some((entry) => entry.id === editingFilament.lastLocationId)
          ? editingFilament.lastLocationId
          : null;
      setBrand(editingFilament.brand);
      setColorName(editingFilament.colorName);
      setColorHex(editingFilament.colorHex);
      setMaterial(editingFilament.material);
      setFreshWeightG(editingFilament.freshWeightG);
      setRemainingWeightG(editingFilament.remainingWeightG);
      setQuantity(editingFilament.quantity);
      setDiameterMm(editingFilament.diameterMm);
      setLocationMode(editingFilament.printerId ? 'printer' : 'storage');
      setLocation(editingFilament.location);
      setLocationId(putAwayTarget ?? (editingFilament.locationId || ''));
      setPrinterId(editingFilament.printerId || '');
      setNotes(editingFilament.notes);
      setExistingPhotoUrl(editingFilament.photoUrl);
      setPendingPhotoDataUrl(null);
      setSource(editingFilament.source);
      setSourced(editingFilament.sourced);
      setNotice(null);
      setDetectionBanner(null);
    } else if (captureDraft) {
      const { analysis, photoDataUrl } = captureDraft;
      const d = analysis.detected;
      setBrand(d.brand || '');
      setColorName(d.colorName || findNearestFilamentColor(d.colorHex).name);
      setColorHex(normalizeHexColor(d.colorHex, '#EA580C'));
      setMaterial(d.material || 'PLA');
      const weight = d.weightGrams ?? 1000;
      setFreshWeightG(weight);
      setRemainingWeightG(weight);
      setQuantity(1);
      setDiameterMm(d.diameterMm ?? 1.75);
      setLocationMode('storage');
      setLocation('');
      setLocationId(initialLocationId);
      setPrinterId('');
      setNotes(d.notes || '');
      setExistingPhotoUrl(null);
      setPendingPhotoDataUrl(photoDataUrl);
      setSource(analysis.mode === 'ai' ? 'ai_vision' : 'color_fallback');
      setSourced({
        provider: analysis.provider,
        detectedAt: new Date().toISOString(),
        confidence: analysis.confidence,
        brand: d.brand || null,
        colorName: d.colorName,
        colorHex: d.colorHex,
        material: d.material,
        weightGrams: d.weightGrams,
        diameterMm: d.diameterMm,
        notes: d.notes || null,
      });
      setNotice(analysis.notice);
      setDetectionBanner(
        analysis.mode === 'ai'
          ? {
              kind: 'ai',
              text: `Auto-filled via ${analysis.provider} vision (${analysis.confidence} confidence). Review and adjust anything below.`,
            }
          : {
              kind: 'fallback',
              text:
                analysis.notice ||
                'Dominant color extracted locally. Enter brand and confirm details below.',
            }
      );
    } else if (barcodeMatch) {
      const weight = barcodeMatch.weightGrams ?? 1000;
      setBrand(barcodeMatch.brand);
      setColorName(barcodeMatch.colorName);
      setColorHex('#6B7280');
      setMaterial(
        FILAMENT_MATERIALS.includes(barcodeMatch.material as FilamentMaterial)
          ? (barcodeMatch.material as FilamentMaterial)
          : 'PLA'
      );
      setFreshWeightG(weight);
      setRemainingWeightG(weight);
      setQuantity(1);
      setDiameterMm(barcodeMatch.diameterMm ?? 1.75);
      setLocationMode('storage');
      setLocation('');
      setLocationId(initialLocationId);
      setPrinterId('');
      setNotes('');
      setExistingPhotoUrl(null);
      setPendingPhotoDataUrl(null);
      setSource('manual');
      setSourced({
        provider: 'manual',
        detectedAt: new Date().toISOString(),
        brand: barcodeMatch.brand,
        colorName: barcodeMatch.colorName,
        material: FILAMENT_MATERIALS.includes(barcodeMatch.material as FilamentMaterial)
          ? (barcodeMatch.material as FilamentMaterial)
          : null,
        weightGrams: barcodeMatch.weightGrams,
        diameterMm: barcodeMatch.diameterMm,
        notes: `Open Filament Database GTIN ${barcodeMatch.gtin}`,
      });
      setNotice(null);
      setDetectionBanner({
        kind: 'ai',
        text: `Filled from the Open Filament Database (GTIN ${barcodeMatch.gtin}). Confirm the color and location.`,
      });
      } else {
      setBrand('');
      setColorName('Signal Orange');
      setColorHex('#EA580C');
      setMaterial('PLA');
      setFreshWeightG(1000);
      setRemainingWeightG(1000);
      setQuantity(1);
      setDiameterMm(1.75);
      setLocationMode('storage');
      setLocation('');
      setLocationId(initialLocationId);
      setPrinterId('');
      setNotes('');
      setExistingPhotoUrl(null);
      setPendingPhotoDataUrl(null);
      setSource('manual');
      setSourced(null);
      setNotice(null);
      setDetectionBanner(null);
    }
  }, [open, editingFilament, captureDraft, barcodeMatch, initialLocationId]);

  if (!open) return null;

  const selectedPrinter =
    locationMode === 'printer' && printerId
      ? printers.find((p) => p.id === printerId) ?? null
      : null;

  const otherMountedOnPrinter =
    selectedPrinter && selectedPrinter.id !== editingFilament?.printerId
      ? selectedPrinter.mountedFilaments.filter((f) => f.id !== editingFilament?.id)
      : [];
  const otherMountedNames = otherMountedOnPrinter.map((f) => `${f.brand} ${f.colorName}`);
  const retiring = loadAsAdditional ? undefined : otherMountedOnPrinter.find((f) => f.id === retireId);
  const retiringName = retiring ? `${retiring.brand} ${retiring.colorName}` : null;
  const putAwayNames = loadAsAdditional
    ? []
    : spoolsToPutAway(otherMountedOnPrinter, retiring?.id ?? null).map((f) => `${f.brand} ${f.colorName}`);
  const putAwayPath = locationPathFor(locations, PUT_AWAY_LOCATION_ID) ?? PUT_AWAY_LOCATION_NAME;
  const puttingAway = Boolean(editingFilament && isAwaitingPutAway(editingFilament)) && locationMode === 'storage' && locationId !== PUT_AWAY_LOCATION_ID;

  const previewImageSrc = pendingPhotoDataUrl || existingPhotoUrl;

  const handleColorPickerChange = (nextHex: string) => {
    const normalized = normalizeHexColor(nextHex, colorHex);
    setColorHex(normalized);
    if (!colorName.trim() || colorName === findNearestFilamentColor(colorHex).name) {
      setColorName(findNearestFilamentColor(normalized).name);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!brand.trim()) {
      setError('Please enter or select a filament brand.');
      return;
    }
    if (!colorName.trim()) {
      setError('Please enter a color name.');
      return;
    }

    const chosen = locations.find((entry) => entry.id === locationId) ?? (newLocation?.id === locationId ? newLocation : undefined);
    if (locationMode === 'storage' && locationId && !chosen) {
      setError('That location is no longer available. Choose another location.');
      return;
    }

    if (locationMode === 'printer' && !selectedPrinter) {
      setError('Choose a printer, or switch to a storage location.');
      return;
    }

    if (retiring && !(await confirm(
      'Delete the used-up spool?',
      `${retiringName} (${retiring.material}) comes off ${selectedPrinter?.name} and is removed from your inventory instead of moving to ${putAwayPath}.`,
      'Delete and save'
    ))) {
      return;
    }

    setSaving(true);
    try {
      let finalPhotoUrl = existingPhotoUrl;
      if (pendingPhotoDataUrl) {
        const uploaded = await api.uploadPhotoDataUrl(pendingPhotoDataUrl);
        finalPhotoUrl = uploaded.photoUrl;
      }

      const resolvedLocation =
        locationMode === 'printer' && selectedPrinter
          ? selectedPrinter.name
          : (!chosen && !editingFilament?.locationId && !editingFilament?.printerId ? location.trim() : '') || undefined;

      const payload: FilamentInput = {
        brand: brand.trim(),
        colorName: colorName.trim(),
        colorHex: normalizeHexColor(colorHex, '#6B7280'),
        material,
        diameterMm,
        freshWeightG,
        remainingWeightG,
        quantity,
        ...placementFields(editingFilament, {
          printerId: locationMode === 'printer' && selectedPrinter ? selectedPrinter.id : null,
          locationId: locationMode === 'storage' && chosen ? chosen.id : null,
          location: resolvedLocation,
          mountedIds: otherMountedOnPrinter.map((f) => f.id),
          loadAsAdditional,
          retireId: retiring?.id ?? null,
        }),
        photoUrl: finalPhotoUrl,
        notes: notes.trim(),
        source,
        sourced,
      };

      const saved = editingFilament
        ? await api.updateFilament(editingFilament.id, payload)
        : await api.createFilament(payload);

      onSaved(saved, Boolean(editingFilament), putAwayNames, retiringName);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save filament');
      onSaveFailed();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet side labelledBy="spool-editor-title" className="max-h-[94dvh] sm:w-[min(600px,calc(100vw-24px))]" onClose={() => { if (!saving) onClose(); }}>
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div>
            <h2 id="spool-editor-title" className="text-[22px] font-semibold tracking-[-0.025em] text-ink">
              {editingFilament
                ? 'Edit spool'
                : captureDraft
                  ? 'Review detected spool'
                  : 'Add a spool'}
            </h2>
            <p className="text-xs text-zinc-500">
              Check the spool label for brand, color, and material.
            </p>
          </div>
          <Button
            onPress={onClose}
            variant="ghost" size="icon-lg"
            aria-label="Close form">
            <X className="h-5 w-5" />
          </Button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          <div className="space-y-4">
            {/* AI / Fallback Notice */}
            {detectionBanner && (
              <div
                className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs ${
                  detectionBanner.kind === 'ai'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                {detectionBanner.kind === 'ai' ? (
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                )}
                <span>{detectionBanner.text}</span>
              </div>
            )}

            {/* Brand */}
            <div>
              <label
                htmlFor="filament-brand"
                className="mb-1.5 block text-xs font-semibold text-zinc-700"
              >
                Brand / Manufacturer *
              </label>
              <Input
                id="filament-brand"
                type="text"
                required
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. Bambu Lab, Polymaker, Prusament..."
                className="w-full px-3.5 py-2.5 text-sm"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {POPULAR_BRANDS.map((b) => (
                  <Toggle
                    key={b}
                    onChange={() => setBrand(b)}
                    isSelected={brand.toLowerCase() === b.toLowerCase()} size="sm"
                 >
                    {b}
                  </Toggle>
                ))}
              </div>
            </div>

            {/* Color Name + Swatch Picker */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="filament-color-name"
                  className="mb-1.5 block text-xs font-semibold text-zinc-700"
                >
                  Color Name *
                </label>
                <Input
                  id="filament-color-name"
                  type="text"
                  required
                  value={colorName}
                  onChange={(e) => setColorName(e.target.value)}
                  placeholder="e.g. Matte Terracotta"
                  className="w-full px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="filament-color-hex"
                  className="mb-1.5 block text-xs font-semibold text-zinc-700"
                >
                  Color Swatch & Hex
                </label>
                <div className="flex items-center gap-2">
                  <label className="relative flex h-[42px] w-12 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-zinc-300 shadow-xs">
                    <span
                      className="h-full w-full"
                      style={{ backgroundColor: normalizeHexColor(colorHex) }}
                    />
                    <input
                      type="color"
                      value={normalizeHexColor(colorHex)}
                      onChange={(e) => handleColorPickerChange(e.target.value)}
                      className="sr-only"
                      aria-label="Pick filament color"
                    />
                  </label>
                  <Input
                    id="filament-color-hex"
                    type="text"
                    value={colorHex}
                    onChange={(e) => setColorHex(e.target.value)}
                    onBlur={() => setColorHex(normalizeHexColor(colorHex, '#6B7280'))}
                    placeholder="#EA580C"
                    className="w-full px-3 py-2.5 font-mono text-sm uppercase"
                  />
                </div>
              </div>
            </div>

            {/* Material Pills */}
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-zinc-700">
                Material Type *
              </span>
              <div className="flex flex-wrap gap-1.5">
                {FILAMENT_MATERIALS.map((mat) => (
                  <Toggle
                    key={mat}
                    onChange={() => setMaterial(mat)}
                    isSelected={material === mat} variant="outline" size="sm"
                 >
                    {mat}
                  </Toggle>
                ))}
              </div>
            </div>

            {/* Photo preview + retake */}
            <div className="flex items-center gap-3.5 rounded-2xl border border-zinc-200 bg-zinc-50 p-3">
              {previewImageSrc ? (
                <img
                  src={previewImageSrc}
                  alt="Captured filament spool"
                  className="h-20 w-20 shrink-0 rounded-xl border border-zinc-200 object-cover"
                />
              ) : (
                <div
                  className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border border-zinc-200"
                  style={{ backgroundColor: colorHex }}
                >
                  <div className="h-7 w-7 rounded-full border-4 border-white/80 bg-zinc-900/30" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-zinc-900">
                  {previewImageSrc ? 'Spool photo attached' : 'No spool photo yet'}
                </p>
                <p className="mt-0.5 text-2xs text-zinc-500">
                  {notice
                    ? 'Swatch extracted from photo center.'
                    : 'Attach or retake a photo to auto-fill color & label.'}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    onPress={onRetakePhoto}
                    variant="outline" size="sm"
                >
                    <Camera className="h-3.5 w-3.5" />
                    {previewImageSrc ? 'Retake Photo' : 'Take / Upload Photo'}
                  </Button>
                  {previewImageSrc && (
                    <button
                      type="button"
                      onClick={() => {
                        setExistingPhotoUrl(null);
                        setPendingPhotoDataUrl(null);
                      }}
                      className="rounded-lg px-2 py-1.5 text-xs font-medium text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Weight */}
            <div className="rounded-2xl border border-zinc-200 bg-zinc-50/80 p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-700">
                  Spool size and what’s left
                </span>
                <div className="flex gap-1">
                  {WEIGHT_PRESETS.map((w) => (
                    <Toggle
                      key={w}
                      onChange={() => {
                        setFreshWeightG(w);
                        if (!editingFilament || remainingWeightG> w) {
                          setRemainingWeightG(w);
                        }
                      }}
                      isSelected={freshWeightG === w} variant="outline" size="sm"
                    >
                      {w >= 1000 ? `${w / 1000}kg` : `${w}g`}
                    </Toggle>
                  ))}
                </div>
              </div>

              <div className="grid gap-2.5">
                <div>
                  <label
                    htmlFor="filament-remaining"
                    className="mb-1 block text-2xs font-medium text-zinc-600"
                  >
                    Left on spool (g)
                  </label>
                  <Input
                    id="filament-remaining"
                    type="number"
                    min={0}
                    max={50000}
                    value={remainingWeightG}
                    onChange={(e) => setRemainingWeightG(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2 text-sm"
                  />
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-200" aria-hidden="true">
                    <div
                      className={`h-full rounded-full ${isLowStock({ remainingWeightG, freshWeightG }) ? 'bg-amber-500' : 'bg-emerald-500'}`}
                      style={{ width: `${Math.round(remainingFraction({ remainingWeightG, freshWeightG }) * 100)}%` }}
                    />
                  </div>
                  <p className="mt-1 text-2xs tabular-nums text-zinc-600" aria-live="polite">
                    {Math.round(remainingFraction({ remainingWeightG, freshWeightG }) * 100)}% of {formatWeight(freshWeightG)} left
                    {editingFilament && remainingWeightG !== editingFilament.remainingWeightG
                      ? ` · ${remainingWeightG < editingFilament.remainingWeightG ? '−' : '+'}${formatWeight(Math.abs(remainingWeightG - editingFilament.remainingWeightG))} since last save`
                      : ''}
                  </p>
                </div>
              </div>
            </div>

            {/* Storage Location or Mounted Printer */}
            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-zinc-800">Where is this spool?</span>
                {(printers.length > 0 || locationMode === 'printer') && (
                  <div className="inline-flex rounded-lg bg-zinc-100 p-0.5 text-2xs font-medium">
                    <Toggle
                      onChange={() => {
                        setLocationMode('storage');
                        setPrinterId('');
                      }}
                      isSelected={locationMode === 'storage'}
                   >
                      In storage
                    </Toggle>
                    <Toggle
                      onChange={() => {
                        setLocationMode('printer');
                        if (!printerId && printers[0]) {
                          setPrinterId(printers[0].id);
                        }
                      }}
                      isSelected={locationMode === 'printer'}
                   >
                      <Printer className="h-3 w-3" />
                      On a printer
                    </Toggle>
                  </div>
                )}
              </div>

              {locationMode === 'storage' ? (
                <div className="grid gap-2">
                    <LocationPicker locations={locations} locationId={locationId} onChange={setLocationId} pending={newLocation} />
                    {puttingAway && (
                      <p className="flex items-start gap-2 rounded-xl bg-up-soft px-3 py-2.5 text-xs text-up">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Saving puts this spool away. It leaves <strong>{putAwayPath}</strong>{editingFilament?.lastLocationId === locationId ? ' and goes back where it was stored last.' : '.'}</span>
                      </p>
                    )}
                    <details className="rounded-lg border border-zinc-200 bg-zinc-50 px-3">
                      <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-zinc-800">Manage storage locations</summary>
                      <p className="mb-3 text-sm text-zinc-600">Location changes save immediately. Your spool draft stays here.</p>
                      <div className="pb-3">
                        <LocationManager locations={locations} onChanged={onLocationsChanged} onToast={onLocationToast} onSelect={(entry) => {
                          setNewLocation(entry);
                          setLocationId(entry.id);
                        }} />
                      </div>
                    </details>
                  </div>
              ) : (
                <div className="space-y-2">
                  <NativeSelect
                    value={printerId}
                    onChange={(e) => {
                      setPrinterId(e.target.value);
                      setLoadAsAdditional(false);
                      setRetireId('');
                    }}
                    className="w-full" selectClassName="px-3.5 py-2.5 text-sm"
                  >
                    <NativeSelectOption value="">Select a printer...</NativeSelectOption>
                    {printers.map((p) => (
                      <NativeSelectOption key={p.id} value={p.id}>
                        {p.name} ({p.mountedFilaments.length} loaded)
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                  {otherMountedOnPrinter.length > 0 && (
                    <div role="status" className="grid gap-3 rounded-xl bg-warn-soft p-3 text-xs text-ink">
                      {loadAsAdditional ? (
                        <p className="flex items-start gap-2">
                          <Layers className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" aria-hidden="true" />
                          <span>
                            <strong>{selectedPrinter?.name}</strong> keeps {otherMountedNames.join(', ')} loaded and holds this spool too.
                          </span>
                        </p>
                      ) : (
                        <>
                          <p className="flex items-start gap-2">
                            <ArrowRightLeft className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" aria-hidden="true" />
                            <span>
                              Saving takes <strong>{otherMountedNames.join(', ')}</strong> off <strong>{selectedPrinter?.name}</strong>.{' '}
                              {putAwayNames.length > 0 && <>{putAwayNames.join(', ')} {putAwayNames.length === 1 ? 'moves' : 'move'} to <strong>{putAwayPath}</strong>.{' '}</>}
                              {retiringName && <>{retiringName} is deleted.</>}
                            </span>
                          </p>
                          {otherMountedOnPrinter.map((f) => (
                            <Checkbox
                              key={f.id}
                              isSelected={retireId === f.id}
                              onChange={(selected) => setRetireId(selected ? f.id : '')}
                              className="text-xs"
                            >
                              {f.brand} {f.colorName} is used up. Delete it instead
                            </Checkbox>
                          ))}
                        </>
                      )}
                      <Checkbox isSelected={loadAsAdditional} onChange={setLoadAsAdditional} className="text-xs">
                        Load as an additional spool instead (AMS or MMU)
                      </Checkbox>
                    </div>
                  )}
                </div>
              )}
            </div>

            <details className="group rounded-2xl border border-zinc-200 px-3.5">
              <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 py-3 text-sm font-semibold text-zinc-800">
                More details
                <span className="truncate text-xs font-normal text-zinc-600">
                  {freshWeightG >= 1000 ? `${freshWeightG / 1000} kg` : `${freshWeightG} g`} new · {quantity} {quantity === 1 ? 'spool' : 'spools'} · {diameterMm} mm{notes.trim() ? ' · notes' : ''}
                </span>
              </summary>
              <div className="grid gap-3 pb-3.5">
                <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="filament-fresh"
                    className="mb-1 block text-2xs font-medium text-zinc-600"
                  >
                    When new (g)
                  </label>
                  <Input
                    id="filament-fresh"
                    type="number"
                    min={50}
                    max={50000}
                    value={freshWeightG}
                    onChange={(e) => setFreshWeightG(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="filament-qty"
                    className="mb-1 block text-2xs font-medium text-zinc-600"
                  >
                    Quantity
                  </label>
                  <Input
                    id="filament-qty"
                    type="number"
                    min={1}
                    max={999}
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                    className="w-full px-3 py-2 text-sm"
                  />
                </div>
                </div>
              <div className="mt-2.5 flex items-center gap-2">
                <span className="text-2xs font-medium text-zinc-600">Diameter:</span>
                {[1.75, 2.85].map((d) => (
                  <Toggle
                    key={d}
                    onChange={() => setDiameterMm(d)}
                    isSelected={diameterMm === d} variant="outline" size="sm"
                 >
                    {d} mm
                  </Toggle>
                ))}
              </div>
            <div>
              <label
                htmlFor="filament-notes"
                className="mb-1.5 block text-xs font-semibold text-zinc-700"
              >
                Notes (print temps, drying, finish)
              </label>
              <Textarea
                id="filament-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Matte finish, dry 4h at 50°C, 210°C nozzle..."
                className="w-full px-3.5 py-2.5 text-sm"
              />
            </div>
              </div>
            </details>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </div>
            )}
          </div>

          {/* Sticky Footer Actions */}
          <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-zinc-200 pt-4">
            <Button
              onPress={onClose}
              variant="outline"
          >
              Cancel
            </Button>
            <Button
              type="submit"
              isDisabled={saving}>
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              {editingFilament ? 'Save changes' : 'Save spool'}
            </Button>
          </div>
        </form>
      </div>
      {confirmDialog}
    </Sheet>
  );
}

function LocationPicker({
  locations,
  locationId,
  onChange,
  pending,
}: {
  locations: StorageLocation[];
  locationId: string;
  onChange: (id: string) => void;
  pending: StorageLocation | null;
}) {
  const options = flattenLocationTree(buildLocationTree(locations));
  const defaultLocation = options.find((node) => node.path === DEFAULT_FILAMENT_LOCATION);
  return (
    <NativeSelect
      aria-label="Storage location"
      value={locationId}
      onChange={(e) => onChange(e.target.value)}
      className="w-full" selectClassName="px-3.5 py-2.5 text-sm"
    >
      <NativeSelectOption value="">{defaultLocation ? 'Use the default location' : `Use default: ${DEFAULT_FILAMENT_LOCATION}`}</NativeSelectOption>
      {pending && !options.some((node) => node.id === pending.id) && <NativeSelectOption value={pending.id}>{pending.name}</NativeSelectOption>}
      {options.map((node) => (
        <NativeSelectOption key={node.id} value={node.id}>
          {node.path}{node.id === defaultLocation?.id ? ' (default)' : ''}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}
